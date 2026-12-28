-- Proof network, part 1: follow-up after hiring, partner desk, proofs accepted without a new test, share links,
-- identity results, badges and facts about employers. Runs after the 20261228 files. Every table is server only.

-- ------------------------------------------------------------ 1. follow-up after hiring
alter table public.consents drop constraint if exists consents_purpose_check;
alter table public.consents add constraint consents_purpose_check check (purpose in ('matching','development','fairness','research','follow_up'));

create table if not exists public.placements (
  id uuid primary key default gen_random_uuid(),
  job_id bigint not null references public.jobs(id) on delete cascade,
  organization_id bigint not null references public.organizations(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  started_on date,
  start_set_by uuid references public.profiles(id) on delete set null,
  person_confirmed_at timestamptz, -- the employee agrees with the start date: a confirmed hire
  status text not null default 'active' check (status in ('active','ended','cancelled')),
  created_at timestamptz not null default now(),
  unique (job_id, person_id)
);
create index if not exists placements_org on public.placements (organization_id);
create index if not exists placements_person on public.placements (person_id);
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  day int not null check (day in (30, 90, 180)),
  side text not null check (side in ('employer','employee')),
  due_on date not null,
  status text not null default 'waiting' check (status in ('waiting','open','answered','skipped')),
  still_employed boolean,
  rating smallint check (rating between 1 and 5), -- employer: the skills were as proven. employee: the job was as described
  note text check (note is null or char_length(note) <= 1000),
  answered_by uuid references public.profiles(id) on delete set null,
  answered_at timestamptz,
  unique (placement_id, day, side)
);
create index if not exists follow_ups_due on public.follow_ups (due_on) where status in ('waiting','open');

create or replace function public.application_to_placement() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status::text = 'hired' then
    insert into public.placements (job_id, organization_id, person_id)
    select j.id, j.organization_id, new.candidate_id from public.jobs j where j.id = new.job_id and j.organization_id is not null
    on conflict (job_id, person_id) do update set status = 'active' where placements.status = 'cancelled';
  elsif tg_op = 'UPDATE' and old.status::text = 'hired' then
    update public.placements set status = 'cancelled' where job_id = new.job_id and person_id = new.candidate_id and status = 'active';
  end if;
  return null;
end $$;
drop trigger if exists applications_to_placement on public.job_applications;
create trigger applications_to_placement after insert or update of status on public.job_applications for each row execute function public.application_to_placement();
insert into public.placements (job_id, organization_id, person_id)
  select distinct j.id, j.organization_id, a.candidate_id from public.job_applications a join public.jobs j on j.id = a.job_id
   where a.status::text = 'hired' and j.organization_id is not null and exists (select 1 from public.profiles p where p.id = a.candidate_id)
  on conflict do nothing;

create or replace function public.set_start_date(p_placement uuid, p_start date, p_by uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  update public.placements set started_on = p_start, start_set_by = p_by,
    person_confirmed_at = case when started_on is distinct from p_start then null else person_confirmed_at end
   where id = p_placement and status = 'active';
  if not found then raise exception 'NO_PLACEMENT'; end if;
  insert into public.follow_ups (placement_id, day, side, due_on)
  select p_placement, d, s, p_start + d from unnest(array[30, 90, 180]) d cross join unnest(array['employer','employee']) s
  on conflict (placement_id, day, side) do update set due_on = excluded.due_on,
    status = case when excluded.due_on > current_date then 'waiting' else follow_ups.status end
   where follow_ups.status in ('waiting','open');
end $$;

-- Opens the questions that are due. Nobody is asked about a person who has not agreed. Unanswered questions close after 45 days.
create or replace function public.open_follow_ups(p_today date default current_date) returns table (id uuid, side text, notify uuid)
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  update public.follow_ups f set status = 'skipped' where f.status in ('waiting','open') and f.due_on < p_today - 45;
  return query
  update public.follow_ups f set status = 'open'
    from public.placements p join public.jobs j on j.id = p.job_id
   where p.id = f.placement_id and f.status = 'waiting' and f.due_on <= p_today and p.status = 'active'
     and public.has_consent(p.person_id, 'follow_up', p.organization_id)
  -- For the employer: whoever set the date or posted the job, if still in the company, otherwise an owner.
  returning f.id, f.side, case f.side when 'employee' then p.person_id else (select x.u from (
      select p.start_set_by u, 1 o union all select j.recruiter_id, 2
      union all (select m.user_id, 3 from public.user_organizations m where m.organization_id = p.organization_id and public.org_role(p.organization_id, m.user_id) = 'owner' order by m.user_id limit 1)
    ) x where x.u is not null and public.org_role(p.organization_id, x.u) in ('owner','recruiter') order by x.o limit 1) end;
end $$;

create or replace function public.answer_follow_up(p_id uuid, p_by uuid, p_still boolean, p_rating int, p_note text) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare f public.follow_ups; p public.placements;
begin
  select * into f from public.follow_ups where id = p_id for update;
  if f.id is null or f.status <> 'open' then raise exception 'NOT_OPEN'; end if;
  select * into p from public.placements where id = f.placement_id;
  if p.status = 'cancelled' then raise exception 'NOT_OPEN'; end if;
  if not public.has_consent(p.person_id, 'follow_up', p.organization_id) then raise exception 'NO_CONSENT'; end if;
  if (f.side = 'employee') is distinct from (p_by = p.person_id) then raise exception 'WRONG_SIDE'; end if;
  -- Only the company itself answers for the company.
  if f.side = 'employer' and coalesce(public.org_role(p.organization_id, p_by), '') not in ('owner','recruiter') then raise exception 'WRONG_SIDE'; end if;
  update public.follow_ups set status = 'answered', still_employed = p_still, rating = p_rating, note = p_note, answered_by = p_by, answered_at = now() where id = p_id;
  if f.side = 'employer' and f.day = 90 then
    insert into public.outcomes (job_id, person_id, kind, value, decided_by) values
      (p.job_id, p.person_id, 'still_employed_90', case when p_still then 'yes' else 'no' end, p_by);
    if p_rating is not null then
      insert into public.outcomes (job_id, person_id, kind, value, decided_by) values (p.job_id, p.person_id, 'manager_rating_90', p_rating::text, p_by);
    end if;
  end if;
  -- After "no longer there" the same side is not asked again. Only the employer's own answer changes what the employer sees.
  if not p_still then
    if f.side = 'employer' then update public.placements set status = 'ended' where id = p.id; end if;
    update public.follow_ups set status = 'skipped' where placement_id = p.id and status in ('waiting','open') and (side = f.side or f.side = 'employer');
  end if;
end $$;

-- Taking the agreement back stops the questions and removes every answer already given.
create or replace function public.follow_up_consent_changed() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.purpose <> 'follow_up' then return null; end if;
  if new.granted then
    update public.follow_ups f set status = 'waiting' from public.placements p
     where p.id = f.placement_id and p.person_id = new.person_id and p.organization_id = new.organization_id and p.status = 'active'
       and f.status = 'skipped' and f.answered_at is null and f.due_on >= current_date;
  else
    update public.follow_ups f set status = 'skipped', still_employed = null, rating = null, note = null, answered_by = null, answered_at = null
      from public.placements p where p.id = f.placement_id and p.person_id = new.person_id and p.organization_id = new.organization_id;
    delete from public.outcomes o using public.placements p
     where p.job_id = o.job_id and p.person_id = o.person_id and p.person_id = new.person_id and p.organization_id = new.organization_id
       and o.kind in ('still_employed_90','manager_rating_90');
    delete from public.events e using public.placements p
     where e.type = 'outcome.recorded' and e.payload->>'person_id' = new.person_id::text and e.payload->>'job_id' = p.job_id::text
       and p.person_id = new.person_id and p.organization_id = new.organization_id and e.payload->>'kind' in ('still_employed_90','manager_rating_90');
    update public.placements set status = 'active' where person_id = new.person_id and organization_id = new.organization_id and status = 'ended';
  end if;
  return null;
end $$;
drop trigger if exists consents_follow_up on public.consents;
create trigger consents_follow_up after insert on public.consents for each row execute function public.follow_up_consent_changed();

-- ------------------------------------------------------------ 2. partner desk
alter table public.partner_credentials add column if not exists skill_id uuid references public.skill_nodes(id) on delete set null;
alter table public.partner_credentials add column if not exists observed_on date;
alter table public.partner_credentials add column if not exists expires_at timestamptz;
alter table public.partner_credentials add column if not exists revoke_reason text check (revoke_reason is null or char_length(revoke_reason) <= 300);
create table if not exists public.partner_requests (
  id uuid primary key default gen_random_uuid(),
  partner_org_id bigint not null references public.organizations(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  level numeric(2,1) not null check (level between 1 and 5),
  message text check (message is null or char_length(message) <= 500),
  status text not null default 'waiting' check (status in ('waiting','confirmed','declined','withdrawn','expired')),
  answer text check (answer is null or char_length(answer) <= 500),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  credential_id uuid references public.partner_credentials(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists partner_requests_one_open on public.partner_requests (partner_org_id, person_id, skill_id) where status = 'waiting';
create index if not exists partner_requests_person on public.partner_requests (person_id);

-- Same as before, and now uses the exact skill, the day it was checked and the end date when the partner gives them.
create or replace function public.credential_to_evidence() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid;
begin
  if tg_op = 'UPDATE' then
    if new.revoked_at is not null then update public.evidence set status = case new.revoke_reason when 'replaced' then 'replaced' else 'withdrawn' end where origin = 'credential:' || new.id and status = 'active'; end if;
    return null;
  end if;
  if new.revoked_at is not null or new.kind = 'placement' or new.issued_by = new.candidate_id then return null; end if; -- nobody proves their own skill
  if new.skill_id is not null then v := new.skill_id;
  elsif new.kind = 'assessment' then v := public.resolve_skill(regexp_replace(new.title, '\s*(assessment|test|évaluation)\s*$', '', 'i'));
  else v := public.resolve_or_propose_skill(new.title, case when new.kind = 'language' then 'language' else 'skill' end); end if;
  if v is null then return null; end if;
  insert into public.evidence (person_id, skill_id, level, source, strength, issuer_org_id, issuer_id, observed_at, expires_at, proof_ref, origin)
  values (new.candidate_id, v, public.level_from_text(new.level), 'partner', public.evidence_strength('partner'), new.partner_org_id,
    (select id from public.profiles where id = new.issued_by), case when new.observed_on < new.created_at::date then new.observed_on::timestamptz else new.created_at end, new.expires_at, new.title, 'credential:' || new.id)
  on conflict (origin) do nothing;
  return null;
end $$;

-- Proofs people gave themselves before this rule stop counting.
update public.evidence set status = 'withdrawn' where origin like 'credential:%' and issuer_id = person_id and status = 'active';

create or replace function public.linked_with(p_org bigint, p_person uuid) returns boolean
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select exists (select 1 from public.org_member_links where organization_id = p_org and user_id = p_person and status = 'accepted')
      or exists (select 1 from public.org_imported_candidates where organization_id = p_org and claimed_by = p_person and status = 'claimed')
$$;

-- Confirms many people at once. One bad row does not stop the others; each row gets its own answer.
create or replace function public.partner_confirm(p_org bigint, p_by uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare r jsonb; out jsonb := '[]'::jsonb; v_person uuid; v_skill uuid; v_level numeric; v_title text; v_kind text; v_seen date; v_months int; v_id uuid; v_request uuid; v_problem text;
begin
  if not exists (select 1 from public.organizations where id = p_org and partner_status = 'approved') then raise exception 'NOT_APPROVED_PARTNER'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_problem := null; v_id := null; v_request := null;
    begin
      v_person := (r->>'person_id')::uuid; v_skill := (r->>'skill_id')::uuid; v_level := (r->>'level')::numeric;
      v_seen := coalesce((r->>'observed_on')::date, current_date); v_months := coalesce((r->>'months')::int, 24); v_request := nullif(r->>'request_id', '')::uuid;
      select n.kind, coalesce((select l.label from public.skill_labels l where l.skill_id = n.id order by l.preferred desc, (l.lang = 'en') desc, l.id limit 1), n.slug)
        into v_kind, v_title from public.skill_nodes n where n.id = v_skill and n.status in ('active','proposed');
      if v_title is null then v_problem := 'UNKNOWN_SKILL';
      elsif v_person = p_by then v_problem := 'OWN_SKILL';
      elsif not public.linked_with(p_org, v_person) then v_problem := 'NOT_LINKED';
      elsif v_level is null or v_level < 1 or v_level > 5 or v_months < 1 or v_months > 60 or v_seen > current_date or v_seen < current_date - 365
        or v_seen + make_interval(months => v_months) <= now() then v_problem := 'BAD_VALUES';
      elsif v_request is not null and not exists (select 1 from public.partner_requests q where q.id = v_request and q.partner_org_id = p_org
        and q.person_id = v_person and q.skill_id = v_skill and q.status = 'waiting') then v_problem := 'REQUEST_CLOSED';
      else
        v_title := left(case when char_length(v_title) < 2 then v_title || ' (skill)' else v_title end, 120);
        update public.partner_credentials set revoked_at = now(), revoke_reason = 'replaced'
         where partner_org_id = p_org and candidate_id = v_person and revoked_at is null and kind <> 'placement' and (skill_id = v_skill or lower(title) = lower(v_title));
        insert into public.partner_credentials (partner_org_id, candidate_id, kind, title, level, issued_by, skill_id, observed_on, expires_at)
        values (p_org, v_person, case when v_kind = 'language' then 'language' else 'skill' end, v_title, trim_scale(round(v_level, 1)) || '/5', p_by, v_skill, v_seen,
          v_seen + make_interval(months => v_months)) returning id into v_id;
        update public.partner_requests set status = 'confirmed', decided_by = p_by, decided_at = now(), credential_id = v_id
         where partner_org_id = p_org and person_id = v_person and skill_id = v_skill and status = 'waiting';
      end if;
    exception when unique_violation then v_problem := 'ALREADY_THERE';
      when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range or check_violation then v_problem := 'BAD_VALUES';
    end;
    out := out || jsonb_build_object('person_id', r->>'person_id', 'skill_id', r->>'skill_id', 'ok', v_problem is null, 'problem', v_problem);
  end loop;
  return out;
end $$;

-- ------------------------------------------------------------ 3. proofs accepted without a new test
create table if not exists public.proof_choices (
  id uuid primary key default gen_random_uuid(),
  job_id bigint not null references public.jobs(id) on delete cascade,
  organization_id bigint references public.organizations(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  choice text not null check (choice in ('accepted','retested')),
  evidence_ids uuid[] not null check (cardinality(evidence_ids) > 0), -- the proofs the employer was looking at
  issuer_org_ids bigint[] not null default '{}',
  reason text check (reason is null or char_length(reason) <= 500),
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, person_id, skill_id)
);
create index if not exists proof_choices_org on public.proof_choices (organization_id);
-- The main measure of the network: how often a proof made elsewhere replaced a new test. Null organization: everyone together.
create or replace function public.proof_reuse(p_org bigint default null) returns jsonb
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select jsonb_build_object('choices', count(*), 'accepted', count(*) filter (where choice = 'accepted'), 'people', count(distinct person_id),
    'employers', count(distinct organization_id), 'choices_90', count(*) filter (where updated_at > now() - interval '90 days'),
    'accepted_90', count(*) filter (where updated_at > now() - interval '90 days' and choice = 'accepted'))
  from public.proof_choices where p_org is null or organization_id = p_org
$$;

-- ------------------------------------------------------------ 6. share links
create table if not exists public.proof_shares (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  label text not null check (char_length(label) between 1 and 80), -- for the member only, such as the name of an employer
  skill_ids uuid[] not null check (cardinality(skill_ids) between 1 and 30),
  show_name boolean not null default true,
  show_identity boolean not null default false,
  views int not null default 0,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists proof_shares_person on public.proof_shares (person_id);
create or replace function public.count_proof_view(p_id uuid) returns void
language sql security definer set search_path to 'pg_catalog','public' as $$ update public.proof_shares set views = views + 1, last_viewed_at = now() where id = p_id $$;

-- ------------------------------------------------------------ 7. facts about employers
alter table public.employer_complaints add column if not exists employer_answer text check (employer_answer is null or char_length(employer_answer) <= 2000);
alter table public.employer_complaints add column if not exists answered_at timestamptz;
alter table public.employer_complaints add column if not exists solved_at timestamptz; -- set by the person who complained, never by the employer
create or replace function public.employer_facts(p_org bigint) returns jsonb
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  with p as (select * from public.placements where organization_id = p_org and status <> 'cancelled'),
  -- One person can answer for both sides; the employee's word counts first.
  kept as (select distinct on (f.placement_id) f.still_employed from public.follow_ups f join p on p.id = f.placement_id
            where f.day = 90 and f.status = 'answered' order by f.placement_id, (f.side = 'employee') desc)
  select public.employer_trust(p_org) || jsonb_build_object(
    'confirmed_hires', (select count(*) from p where person_confirmed_at is not null and started_on <= current_date),
    'asked_90', (select count(*) from kept), 'kept_90', (select count(*) from kept where still_employed),
    'job_as_described', (select round(avg(f.rating), 1) from public.follow_ups f join p on p.id = f.placement_id where f.side = 'employee' and f.status = 'answered' and f.rating is not null having count(*) >= 5),
    'solved_complaints', (select count(*) from public.employer_complaints where organization_id = p_org and status = 'upheld' and solved_at is not null),
    'proof_choices', (select count(*) from public.proof_choices where organization_id = p_org),
    'proofs_accepted', (select count(*) from public.proof_choices where organization_id = p_org and choice = 'accepted'))
$$;

-- ------------------------------------------------------------ 8. how the people a partner confirmed are doing
-- Counts only people who agreed to be part of group results. The server hides small groups and rounds before anyone sees this.
create or replace function public.partner_results(p_org bigint, p_year int) returns table (skill_id uuid, people bigint, applied bigint, interviewed bigint, hired bigint, asked_90 bigint, kept_90 bigint)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  with c as (
    select e.person_id, e.skill_id, min(e.observed_at) as since from public.evidence e
     where e.issuer_org_id = p_org and e.source = 'partner' and e.status in ('active','replaced') and extract(year from e.observed_at) = p_year
       and public.has_consent(e.person_id, 'research') group by 1, 2),
  person as (
    select c.person_id, min(c.since) as since from c group by 1),
  facts as (
    select p.person_id,
      exists (select 1 from public.job_applications a where a.candidate_id = p.person_id and a.created_at >= p.since) as applied,
      exists (select 1 from public.job_applications a where a.candidate_id = p.person_id and a.created_at >= p.since and a.status::text in ('interview','offer','hired')) as interviewed,
      exists (select 1 from public.placements h where h.person_id = p.person_id and h.created_at >= p.since and h.status <> 'cancelled') as hired,
      (select f.still_employed from public.placements h join public.follow_ups f on f.placement_id = h.id where h.person_id = p.person_id and h.created_at >= p.since
        and f.day = 90 and f.status = 'answered' order by (f.side = 'employee') desc, f.answered_at desc limit 1) as kept
    from person p)
  select c.skill_id, count(distinct f.person_id), count(distinct f.person_id) filter (where f.applied), count(distinct f.person_id) filter (where f.interviewed),
    count(distinct f.person_id) filter (where f.hired), count(distinct f.person_id) filter (where f.kept is not null), count(distinct f.person_id) filter (where f.kept)
  from c join facts f on f.person_id = c.person_id group by grouping sets ((c.skill_id), ())
$$;

-- ------------------------------------------------------------ 9. identity: the result and the day, nothing else
create table if not exists public.identity_checks (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('didit','manual')),
  result text not null check (result in ('verified','failed','expired')),
  checked_at timestamptz not null default now(),
  source text not null,
  unique (source, result)
);
create index if not exists identity_checks_person on public.identity_checks (person_id, checked_at desc);
create or replace function public.submission_to_identity_check() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v text := case new.status::text when 'approved' then 'verified' when 'declined' then 'failed' when 'rejected' then 'failed' when 'expired' then 'expired' end;
begin
  if v is null or new.verification_type::text not in ('identity','didit') then return null; end if;
  insert into public.identity_checks (person_id, provider, result, checked_at, source)
  values (new.user_id, case new.verification_type::text when 'didit' then 'didit' else 'manual' end, v, now(), 'submission:' || new.id)
  on conflict (source, result) do update set checked_at = excluded.checked_at;
  return null;
end $$;
-- Marks the file of a decided identity check for removal. Files decided before this release are not marked.
create or replace function public.mark_identity_document() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if old.status::text = 'pending' and new.status::text in ('approved','rejected') and new.verification_type::text in ('identity','didit') and new.document_url is not null then
    new.remove_document := true;
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.verification_submissions') is not null then
    alter table public.verification_submissions add column if not exists remove_document boolean not null default false;
    drop trigger if exists submissions_mark_document on public.verification_submissions;
    create trigger submissions_mark_document before update of status on public.verification_submissions for each row execute function public.mark_identity_document();
    drop trigger if exists submissions_to_identity_check on public.verification_submissions;
    create trigger submissions_to_identity_check after insert or update of status on public.verification_submissions for each row execute function public.submission_to_identity_check();
    insert into public.identity_checks (person_id, provider, result, checked_at, source)
    select s.user_id, case s.verification_type::text when 'didit' then 'didit' else 'manual' end, 'verified', coalesce(s.reviewed_at, s.created_at), 'submission:' || s.id
      from public.verification_submissions s join public.profiles p on p.id = s.user_id
     where s.status::text = 'approved' and s.verification_type::text in ('identity','didit') on conflict do nothing;
  end if;
end $$;

-- ------------------------------------------------------------ 10. badges
create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  status_index int generated always as identity unique, -- place in the public list of withdrawn badges
  person_id uuid references public.profiles(id) on delete set null,
  evidence_id uuid unique references public.evidence(id) on delete set null,
  salt text not null,
  created_at timestamptz not null default now()
);
create index if not exists badges_person on public.badges (person_id);
-- A badge is withdrawn when its proof is withdrawn, disputed, replaced by a newer one, or gone.
create or replace function public.withdrawn_badges() returns setof int
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select b.status_index from public.badges b left join public.evidence e on e.id = b.evidence_id where e.id is null or e.status in ('withdrawn','disputed','replaced') order by 1
$$;

-- ------------------------------------------------------------ skills that are joined later
create or replace function public.moved_skill() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.merged_into is null or new.merged_into is not distinct from old.merged_into then return null; end if;
  update public.partner_credentials set skill_id = new.merged_into where skill_id = new.id;
  delete from public.partner_requests q where q.skill_id = new.id and q.status = 'waiting' and exists (select 1 from public.partner_requests x
    where x.partner_org_id = q.partner_org_id and x.person_id = q.person_id and x.skill_id = new.merged_into and x.status = 'waiting');
  update public.partner_requests set skill_id = new.merged_into where skill_id = new.id;
  delete from public.proof_choices q where q.skill_id = new.id and exists (select 1 from public.proof_choices x where x.job_id = q.job_id and x.person_id = q.person_id and x.skill_id = new.merged_into);
  update public.proof_choices set skill_id = new.merged_into where skill_id = new.id;
  update public.proof_shares set skill_ids = array_replace(skill_ids, new.id, new.merged_into) where new.id = any (skill_ids);
  return null;
end $$;
drop trigger if exists skills_moved on public.skill_nodes;
create trigger skills_moved after update of merged_into on public.skill_nodes for each row execute function public.moved_skill();

-- ------------------------------------------------------------ access: the server only
do $$ declare t text; f text; begin
  foreach t in array array['placements','follow_ups','partner_requests','proof_choices','proof_shares','identity_checks','badges'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach f in array array['set_start_date(uuid,date,uuid)','open_follow_ups(date)','answer_follow_up(uuid,uuid,boolean,int,text)','linked_with(bigint,uuid)','partner_confirm(bigint,uuid,jsonb)',
    'proof_reuse(bigint)','count_proof_view(uuid)','employer_facts(bigint)','partner_results(bigint,int)','withdrawn_badges()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['application_to_placement()','follow_up_consent_changed()','submission_to_identity_check()','moved_skill()','credential_to_evidence()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
