-- Closes gaps found in the access review. Safe to run twice.

-- ------------------------------------------------------------ decisions
-- A decision covers one stage change. Moving back and forward again needs a new one.
alter table public.outcomes add column if not exists used_at timestamptz;
update public.outcomes set used_at = created_at where kind = 'decision' and used_at is null;

-- Who moved an application. Not readable by members: it only decides who may answer an appeal.
create table if not exists public.stage_movers (
  job_id bigint not null references public.jobs(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  moved_by uuid not null references public.profiles(id) on delete cascade,
  moved_at timestamptz not null default now(),
  primary key (job_id, person_id, moved_by)
);
alter table public.stage_movers enable row level security;
revoke all on public.stage_movers from anon, authenticated;
grant all on public.stage_movers to service_role;

create or replace function public.application_needs_decision() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v_decision bigint; v_value text;
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  -- Applicants cannot move their own application, whatever the client sends.
  if auth.uid() is not null and auth.uid() = new.candidate_id and new.status::text in ('screening','interview','offer','hired','rejected') then
    raise exception 'NOT_YOUR_DECISION';
  end if;
  if new.status::text in ('offer','hired','rejected') and exists (select 1 from public.job_requirements where job_id = new.job_id) then
    select o.id, o.value into v_decision, v_value from public.outcomes o
     where o.job_id = new.job_id and o.person_id = new.candidate_id and o.kind = 'decision' and o.used_at is null order by o.id desc limit 1;
    if v_value is distinct from new.status::text then raise exception 'DECISION_NEEDED'; end if;
    update public.outcomes set used_at = now() where id = v_decision;
  end if;
  return new;
end $$;
drop trigger if exists applications_need_decision on public.job_applications;
create trigger applications_need_decision before insert or update of status on public.job_applications for each row execute function public.application_needs_decision();

create or replace function public.record_decision(p_job bigint, p_person uuid, p_value text, p_reason text, p_by uuid) returns text
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare cur text; nxt text;
begin
  if p_by is null then raise exception 'A_PERSON_MUST_DECIDE'; end if;
  select status::text into cur from public.job_applications where job_id = p_job and candidate_id = p_person for update;
  if cur is null then raise exception 'NO_APPLICATION'; end if;
  insert into public.outcomes (job_id, person_id, kind, value, reason, decided_by) values (p_job, p_person, 'decision', p_value, p_reason, p_by);
  nxt := case p_value when 'advance' then case cur when 'applied' then 'screening' when 'screening' then 'interview' else cur end when 'hold' then cur else p_value end;
  if nxt <> cur then update public.job_applications set status = nxt where job_id = p_job and candidate_id = p_person; end if;
  -- A decision that moved nothing must not be kept for later.
  update public.outcomes set used_at = now() where job_id = p_job and person_id = p_person and kind = 'decision' and used_at is null;
  return nxt;
end $$;

-- ------------------------------------------------------------ hiring board
-- A job only writes to a board of its own organization, or one its recruiter works for.
create or replace function public.application_to_pipeline() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v_project bigint; v_org bigint;
begin
  if tg_op = 'DELETE' then
    delete from public.project_pipeline where job_id = old.job_id and candidate_id = old.candidate_id and stage = 'applied';
    return null;
  end if;
  if new.candidate_id is null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return null; end if;
  end if;
  select rp.id, rp.org_id into v_project, v_org from public.jobs j join public.recruiter_projects rp on rp.id = j.project_id
   where j.id = new.job_id and rp.org_id is not null
     and (rp.org_id = j.organization_id or public.org_role(rp.org_id, j.recruiter_id) in ('owner','recruiter'));
  if v_project is null then return null; end if;
  insert into public.project_pipeline as c (project_id, organization_id, candidate_id, job_id, stage)
  values (v_project, v_org, new.candidate_id, new.job_id,
          case when new.status in ('applied','screening','interview','offer','hired','rejected') then new.status else 'applied' end)
  on conflict (project_id, candidate_id) where candidate_id is not null
  do update set stage = excluded.stage, job_id = excluded.job_id, updated_at = now()
  where c.stage is distinct from excluded.stage or c.job_id is distinct from excluded.job_id;
  return null;
end $$;

create or replace function public.pipeline_to_application() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.job_id is not null and new.candidate_id is not null and new.stage <> 'shortlist' then
    update public.job_applications set status = new.stage
     where job_id = new.job_id and candidate_id = new.candidate_id and status is distinct from new.stage;
    if found and exists (select 1 from public.profiles where id = new.updated_by) then
      insert into public.stage_movers (job_id, person_id, moved_by) values (new.job_id, new.candidate_id, new.updated_by) on conflict do nothing;
    end if;
  end if;
  return null;
end $$;

-- ------------------------------------------------------------ who may be compared
-- People who agreed to be found are only compared with jobs that are open.
create or replace function public.match_pool(p_job bigint, p_limit int default 500) returns table (person_id uuid, applied boolean)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select person_id, bool_or(applied) from (
    (select candidate_id person_id, true applied from public.job_applications where job_id = p_job and status::text <> 'rejected' order by created_at limit p_limit)
    union all
    (select p.person_id, false from (
        select e.person_id, count(distinct e.skill_id) n from public.evidence e join public.job_requirements r on r.job_id = p_job and r.skill_id = e.skill_id
         where e.status = 'active' group by e.person_id) p
      join public.jobs j on j.id = p_job and j.status::text = 'open'
     where p.person_id is distinct from j.recruiter_id and public.has_consent(p.person_id, 'matching')
       and not public.is_blocked_between(p.person_id, j.recruiter_id)
       and not exists (select 1 from public.job_applications a where a.job_id = p_job and a.candidate_id = p.person_id)
     order by p.n desc, md5(p.person_id::text) limit p_limit)
  ) x group by person_id
$$;

-- ------------------------------------------------------------ appeals
-- Everyone who took part in what is being appealed. None of them may answer.
create or replace function public.appeal_deciders(p_subject text, p_ref text, p_person uuid) returns setof uuid
language plpgsql stable security definer set search_path to 'pg_catalog','public' as $$
begin
  if p_subject in ('decision','match') and p_ref ~ '^\d{1,18}$' then
    return query select o.decided_by from public.outcomes o where o.job_id = p_ref::bigint and o.person_id = p_person and o.kind = 'decision' and o.decided_by is not null
      union select m.moved_by from public.stage_movers m where m.job_id = p_ref::bigint and m.person_id = p_person;
    -- Nobody recorded: the person who posted the job is the best guess.
    if not found then return query select j.recruiter_id from public.jobs j where j.id = p_ref::bigint and j.recruiter_id is not null; end if;
  elsif p_subject = 'skill' then
    return query select e.issuer_id from public.evidence e where e.id::text = p_ref and e.issuer_id is not null;
  elsif p_subject = 'assessment' then
    return query select coalesce(t.scored_by, a.created_by) from public.assessment_attempts t join public.assessments a on a.id = t.assessment_id
      where t.id::text = p_ref and coalesce(t.scored_by, a.created_by) is not null;
  end if;
end $$;
create or replace function public.appeal_needs_another_person() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status <> 'open' and (new.decided_by is null or new.decided_by = new.person_id or new.decided_by = new.original_decider
     or new.decided_by in (select d from public.appeal_deciders(new.subject, new.subject_ref, new.person_id) d)) then raise exception 'ANOTHER_PERSON_MUST_DECIDE'; end if;
  return new;
end $$;
create or replace function public.appeals_decided_by(p_org bigint, p_user uuid) returns setof uuid
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select a.id from public.appeals a where a.organization_id = p_org
     and (p_user in (a.original_decider, a.person_id) or p_user in (select d from public.appeal_deciders(a.subject, a.subject_ref, a.person_id) d))
$$;

-- Partner proof now says who issued it.
create or replace function public.credential_to_evidence() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid;
begin
  if tg_op = 'UPDATE' then
    if new.revoked_at is not null then update public.evidence set status = 'withdrawn' where origin = 'credential:' || new.id and status = 'active'; end if;
    return null;
  end if;
  if new.revoked_at is not null or new.kind = 'placement' then return null; end if;
  -- An assessment title such as "Customer support assessment" only counts when it names a known skill.
  if new.kind = 'assessment' then v := public.resolve_skill(regexp_replace(new.title, '\s*(assessment|test|évaluation)\s*$', '', 'i'));
  else v := public.resolve_or_propose_skill(new.title, case when new.kind = 'language' then 'language' else 'skill' end); end if;
  if v is null then return null; end if;
  insert into public.evidence (person_id, skill_id, level, source, strength, issuer_org_id, issuer_id, observed_at, proof_ref, origin)
  values (new.candidate_id, v, public.level_from_text(new.level), 'partner',
          -- Nobody confirms their own skill, not even as a partner.
          case when new.issued_by = new.candidate_id then public.evidence_strength('self') else public.evidence_strength('partner') end,
          new.partner_org_id, (select p.id from public.profiles p where p.id = new.issued_by), new.created_at, new.title, 'credential:' || new.id)
  on conflict (origin) do nothing;
  return null;
end $$;
update public.evidence e set issuer_id = p.id from public.partner_credentials c join public.profiles p on p.id = c.issued_by
 where e.origin = 'credential:' || c.id and e.issuer_id is null;

-- ------------------------------------------------------------ tests
-- A test only counts as watched when a named person says they were there.
alter table public.assessment_attempts add column if not exists supervised_by uuid references public.profiles(id) on delete set null;

-- ------------------------------------------------------------ fairness totals
-- Employers see a monthly picture. Live totals would show how one person answered as soon as that person moved.
create table if not exists public.fairness_snapshots (
  organization_id bigint primary key references public.organizations(id) on delete cascade,
  taken_at timestamptz not null default now(),
  counts jsonb not null
);
alter table public.fairness_snapshots enable row level security;
revoke all on public.fairness_snapshots from anon, authenticated;
grant all on public.fairness_snapshots to service_role;

-- ------------------------------------------------------------ joining skills
create or replace function public.merge_skill(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if p_from = p_into or not exists (select 1 from public.skill_nodes where id = p_into and status = 'active')
     or not exists (select 1 from public.skill_nodes where id = p_from and status = 'proposed') then raise exception 'CANNOT_MERGE'; end if;
  update public.evidence set skill_id = p_into where skill_id = p_from;
  delete from public.job_requirements r where r.skill_id = p_from and exists (select 1 from public.job_requirements x where x.job_id = r.job_id and x.skill_id = p_into);
  update public.job_requirements set skill_id = p_into where skill_id = p_from;
  delete from public.role_requirements r where r.skill_id = p_from and exists (select 1 from public.role_requirements x where x.role_profile_id = r.role_profile_id and x.skill_id = p_into);
  update public.role_requirements set skill_id = p_into where skill_id = p_from;
  update public.assessments set skill_id = p_into where skill_id = p_from;
  update public.assessment_items set skill_id = p_into where skill_id = p_from;
  update public.learning_items set skill_id = p_into where skill_id = p_from;
  -- Only one open plan per person, skill and company.
  update public.learning_plans a set status = 'cancelled' where a.skill_id = p_from and a.status in ('planned','started','completed')
     and exists (select 1 from public.learning_plans b where b.skill_id = p_into and b.person_id = a.person_id
       and b.organization_id is not distinct from a.organization_id and b.status in ('planned','started','completed'));
  update public.learning_plans set skill_id = p_into where skill_id = p_from;
  update public.tna_gaps g set skill_id = p_into where g.skill_id = p_from
     and not exists (select 1 from public.tna_gaps x where x.cycle_id = g.cycle_id and x.skill_id = p_into);
  update public.interview_kits set questions = replace(questions::text, p_from::text, p_into::text)::jsonb where questions::text like '%' || p_from || '%';
  insert into public.skill_labels (skill_id, lang, label) select p_into, lang, label from public.skill_labels where skill_id = p_from on conflict do nothing;
  delete from public.skill_states where skill_id = p_from;
  update public.skill_nodes set status = 'merged', merged_into = p_into where id = p_from;
end $$;

-- ------------------------------------------------------------ events
-- A new hire does not wait behind thousands of older events.
create or replace function public.claim_events(p_limit int default 50) returns setof public.events
language sql security definer set search_path to 'pg_catalog','public' as $$
  update public.events e set status = 'working', attempts = e.attempts + 1, run_at = now() + interval '5 minutes'
   where e.id in (select id from public.events where status in ('pending','working') and run_at <= now()
                  order by (type = 'application.stage_changed') desc, id limit least(greatest(p_limit, 1), 500) for update skip locked)
  returning e.*
$$;

revoke all on function public.application_needs_decision(), public.record_decision(bigint, uuid, text, text, uuid), public.application_to_pipeline(), public.pipeline_to_application(),
  public.match_pool(bigint, int), public.appeal_deciders(text, text, uuid), public.appeal_needs_another_person(), public.appeals_decided_by(bigint, uuid),
  public.credential_to_evidence(), public.merge_skill(uuid, uuid), public.claim_events(int) from public, anon, authenticated;
grant execute on function public.record_decision(bigint, uuid, text, text, uuid), public.match_pool(bigint, int), public.appeal_deciders(text, text, uuid),
  public.appeals_decided_by(bigint, uuid), public.merge_skill(uuid, uuid), public.claim_events(int) to service_role;
