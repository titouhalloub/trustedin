-- Phase 3 of the employment platform: match runs, suggestions, tests, interviews, decisions, appeals and fairness.
create table if not exists public.match_runs (
  id uuid primary key default gen_random_uuid(),
  job_id bigint not null references public.jobs(id) on delete cascade,
  model_id uuid not null references public.model_versions(id),
  requirements jsonb not null, -- the requirements as they were, so the run can be explained later
  people int not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists match_runs_job on public.match_runs (job_id, created_at desc);
create table if not exists public.match_results (
  run_id uuid not null references public.match_runs(id) on delete cascade,
  job_id bigint not null references public.jobs(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  fit_low numeric(5,2) not null, fit_high numeric(5,2) not null,
  candidate_fit numeric(5,2),
  reasons jsonb not null default '[]'::jsonb,
  open_checks jsonb not null default '[]'::jsonb,
  primary key (run_id, job_id, person_id)
);
create index if not exists match_results_person on public.match_results (person_id, job_id);
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('job','skill','career','training')),
  ref text not null,
  title text not null,
  score numeric not null,
  reasons jsonb not null default '[]'::jsonb,
  status text not null default 'new' check (status in ('new','seen','dismissed','saved','acted')),
  dismiss_reason text check (dismiss_reason is null or char_length(dismiss_reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, kind, ref)
);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint references public.organizations(id) on delete cascade, -- null: made by Trustedin
  title text not null check (char_length(title) between 3 and 160),
  kind text not null check (kind in ('knowledge','language','work_sample','portfolio')),
  skill_id uuid not null references public.skill_nodes(id),
  lang text not null default 'en' check (lang in ('en','fr','ar')),
  instructions text check (instructions is null or char_length(instructions) <= 5000),
  item_ids uuid[] not null default '{}',
  rubric jsonb not null default '[]'::jsonb,
  max_level smallint not null default 5 check (max_level between 1 and 5),
  minutes int check (minutes is null or minutes between 1 and 480),
  supervised boolean not null default false,
  status text not null default 'active' check (status in ('draft','active','retired')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists assessments_org on public.assessments (organization_id);
-- The item bank. Answers never leave the server.
create table if not exists public.assessment_items (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint references public.organizations(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id),
  level smallint not null check (level between 1 and 5),
  lang text not null default 'en' check (lang in ('en','fr','ar')),
  question text not null check (char_length(question) between 5 and 2000),
  options jsonb not null check (jsonb_typeof(options) = 'array'),
  answer int not null check (answer >= 0),
  author_id uuid references public.profiles(id) on delete set null,
  reviewer_id uuid references public.profiles(id) on delete set null,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  check (answer < jsonb_array_length(options)),
  check (reviewer_id is null or reviewer_id is distinct from author_id)
);
create index if not exists assessment_items_org on public.assessment_items (organization_id, skill_id);
create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  job_id bigint references public.jobs(id) on delete set null,
  status text not null default 'invited' check (status in ('invited','started','submitted','scored','expired')),
  adjustment_percent int not null default 0 check (adjustment_percent between 0 and 200), -- extra time, as a reasonable adjustment
  started_at timestamptz, due_at timestamptz, submitted_at timestamptz, scored_at timestamptz,
  answers jsonb not null default '{}'::jsonb,
  result jsonb, level numeric(2,1),
  invited_by uuid references public.profiles(id) on delete set null,
  scored_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists attempts_one_open on public.assessment_attempts (assessment_id, person_id) where status in ('invited','started','submitted');
create index if not exists attempts_person on public.assessment_attempts (person_id);
create index if not exists attempts_job on public.assessment_attempts (job_id);

create table if not exists public.interview_kits (
  id uuid primary key default gen_random_uuid(),
  job_id bigint not null references public.jobs(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  questions jsonb not null check (jsonb_typeof(questions) = 'array'), -- [{"id","skill_id","text","good","weak"}]
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists interview_kits_one_per_job on public.interview_kits (job_id);
create table if not exists public.scorecards (
  id uuid primary key default gen_random_uuid(),
  kit_id uuid not null references public.interview_kits(id) on delete cascade,
  job_id bigint not null references public.jobs(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  assessor_id uuid not null references public.profiles(id) on delete cascade,
  ratings jsonb not null default '{}'::jsonb, -- {"question id":{"score":1-5,"note":"what the person said"}}
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (kit_id, person_id, assessor_id)
);
create or replace function public.scorecard_is_final() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if old.submitted_at is not null and (new.ratings is distinct from old.ratings or new.submitted_at is distinct from old.submitted_at) then raise exception 'SCORECARD_IS_FINAL'; end if;
  return new;
end $$;
drop trigger if exists scorecards_final on public.scorecards;
create trigger scorecards_final before update on public.scorecards for each row execute function public.scorecard_is_final();

create table if not exists public.outcomes (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.jobs(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('decision','still_employed_90','manager_rating_90')),
  value text not null check (char_length(value) <= 60),
  reason text check (reason is null or char_length(reason) <= 2000),
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind <> 'decision' or (reason is not null and char_length(btrim(reason)) >= 10 and value in ('advance','offer','hired','rejected','hold')))
);
create index if not exists outcomes_job on public.outcomes (job_id, person_id);

create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (subject in ('skill','match','trust','decision','assessment')),
  subject_ref text not null check (char_length(subject_ref) <= 100),
  organization_id bigint references public.organizations(id) on delete set null,
  message text not null check (char_length(btrim(message)) between 10 and 3000),
  original_decider uuid references public.profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open','upheld','dismissed')),
  due_on date not null,
  decided_by uuid references public.profiles(id) on delete set null,
  answer text check (answer is null or char_length(answer) <= 3000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (status = 'open' or (answer is not null and char_length(btrim(answer)) >= 10))
);
create unique index if not exists appeals_one_open on public.appeals (person_id, subject, subject_ref) where status = 'open';
create index if not exists appeals_open on public.appeals (due_on) where status = 'open';
create or replace function public.appeal_needs_another_person() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if new.status <> 'open' and (new.decided_by is null or new.decided_by = new.person_id or new.decided_by = new.original_decider) then raise exception 'ANOTHER_PERSON_MUST_DECIDE'; end if;
  return new;
end $$;
drop trigger if exists appeals_other_person on public.appeals;
create trigger appeals_other_person before insert or update on public.appeals for each row execute function public.appeal_needs_another_person();
create or replace function public.working_days_after(p_from date, p_days int) returns date
language plpgsql immutable set search_path to 'pg_catalog' as $$
declare d date := p_from; n int := 0;
begin
  while n < p_days loop d := d + 1; if extract(isodow from d) < 6 then n := n + 1; end if; end loop;
  return d;
end $$;

-- Optional answers used only for group totals. Recruiters never see them.
create table if not exists public.fairness_answers (
  person_id uuid primary key references public.profiles(id) on delete cascade,
  gender text check (gender in ('woman','man','other')),
  age_band text check (age_band in ('under_30','30_49','50_plus')),
  disability text check (disability in ('yes','no')),
  updated_at timestamptz not null default now()
);
-- Totals only, only from people who agreed, and never for one or two people.
create or replace function public.fairness_counts(p_job_ids bigint[]) returns table (dimension text, grp text, applied bigint, advanced bigint, hired bigint)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  with a as (
    select distinct on (ja.job_id, ja.candidate_id) ja.status, f.gender, f.age_band, f.disability,
      exists (select 1 from public.outcomes o where o.job_id = ja.job_id and o.person_id = ja.candidate_id and o.kind = 'decision' and o.value in ('advance','offer','hired')) moved
    from public.job_applications ja join public.fairness_answers f on f.person_id = ja.candidate_id
    where ja.job_id = any (p_job_ids) and public.has_consent(ja.candidate_id, 'fairness')
  )
  select d, g, count(*), count(*) filter (where status in ('interview','offer','hired') or moved), count(*) filter (where status = 'hired')
  from a cross join lateral (values ('gender', a.gender), ('age', a.age_band), ('disability', a.disability)) v(d, g)
  where g is not null group by d, g having count(*) >= 5
$$;

create or replace function public.learning_and_test_events() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status is distinct from old.status and new.status = 'scored' then
    perform public.emit_event('assessment.completed', jsonb_build_object('attempt_id', new.id, 'person_id', new.person_id, 'job_id', new.job_id));
  end if;
  return null;
end $$;
drop trigger if exists attempt_scored_event on public.assessment_attempts;
create trigger attempt_scored_event after update of status on public.assessment_attempts for each row execute function public.learning_and_test_events();
create or replace function public.outcome_event() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  perform public.emit_event('outcome.recorded', jsonb_build_object('job_id', new.job_id, 'person_id', new.person_id, 'kind', new.kind, 'value', new.value));
  return null;
end $$;
drop trigger if exists outcome_recorded_event on public.outcomes;
create trigger outcome_recorded_event after insert on public.outcomes for each row execute function public.outcome_event();

-- Saves a job's requirements in one step, so nobody sees half of them.
create or replace function public.save_job_requirements(p_job bigint, p_rows jsonb, p_rules jsonb, p_internal boolean) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  delete from public.job_requirements where job_id = p_job;
  insert into public.job_requirements (job_id, skill_id, min_level, importance, must_have, reason)
  select p_job, (r->>'skill_id')::uuid, (r->>'min_level')::numeric, (r->>'importance')::smallint, coalesce((r->>'must_have')::boolean, false), nullif(r->>'reason', '')
    from jsonb_array_elements(p_rows) r;
  update public.jobs set fixed_rules = coalesce(p_rules, '{}'::jsonb), internal_only = coalesce(p_internal, false) where id = p_job;
  perform public.emit_event('job.requirements_changed', jsonb_build_object('job_id', p_job));
end $$;

-- Joins a proposed skill with a known one. Proof and requirements move over, and the old name keeps working.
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
  insert into public.skill_labels (skill_id, lang, label) select p_into, lang, label from public.skill_labels where skill_id = p_from on conflict do nothing;
  delete from public.skill_states where skill_id = p_from;
  update public.skill_nodes set status = 'merged', merged_into = p_into where id = p_from;
end $$;

-- Who can be compared with a job: people who applied, and people who agreed to be found and have proof of a needed skill.
create or replace function public.match_pool(p_job bigint, p_limit int default 500) returns table (person_id uuid, applied boolean)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select person_id, bool_or(applied) from (
    (select candidate_id person_id, true applied from public.job_applications where job_id = p_job and status::text <> 'rejected' order by created_at limit p_limit)
    union all
    (select p.person_id, false from (
        select e.person_id, count(distinct e.skill_id) n from public.evidence e join public.job_requirements r on r.job_id = p_job and r.skill_id = e.skill_id
         where e.status = 'active' group by e.person_id) p
      join public.jobs j on j.id = p_job
     where p.person_id is distinct from j.recruiter_id and public.has_consent(p.person_id, 'matching')
       and not public.is_blocked_between(p.person_id, j.recruiter_id)
       and not exists (select 1 from public.job_applications a where a.job_id = p_job and a.candidate_id = p.person_id)
     order by p.n desc, md5(p.person_id::text) limit p_limit)
  ) x group by person_id
$$;

-- Once a job has requirements, an offer, a hire or a rejection needs a recorded decision by a person, with a reason.
create or replace function public.application_needs_decision() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status is distinct from old.status and new.status::text in ('offer','hired','rejected')
     and exists (select 1 from public.job_requirements where job_id = new.job_id)
     and new.status::text is distinct from (select o.value from public.outcomes o where o.job_id = new.job_id and o.person_id = new.candidate_id and o.kind = 'decision' order by o.id desc limit 1)
  then raise exception 'DECISION_NEEDED'; end if;
  return new;
end $$;
drop trigger if exists applications_need_decision on public.job_applications;
create trigger applications_need_decision before update of status on public.job_applications for each row execute function public.application_needs_decision();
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
  return nxt;
end $$;

-- ------------------------------------------------------------ access
do $$ declare t text; begin
  foreach t in array array['match_runs','match_results','recommendations','assessments','assessment_items','assessment_attempts','interview_kits','scorecards','outcomes','appeals','fairness_answers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  -- Members read their own suggestions, appeals and optional answers. Everything else is shown by the server, which hides
  -- test answers, other assessors' scores and other candidates.
  foreach t in array array['recommendations','appeals','fairness_answers'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for select to authenticated using (person_id = (select auth.uid()))', t);
  end loop;
end $$;
revoke all on function public.fairness_counts(bigint[]), public.save_job_requirements(bigint, jsonb, jsonb, boolean), public.learning_and_test_events(),
  public.merge_skill(uuid, uuid), public.match_pool(bigint, int), public.record_decision(bigint, uuid, text, text, uuid), public.application_needs_decision(), public.outcome_event(), public.scorecard_is_final(), public.appeal_needs_another_person() from public, anon, authenticated;
grant execute on function public.merge_skill(uuid, uuid), public.match_pool(bigint, int), public.record_decision(bigint, uuid, text, text, uuid), public.fairness_counts(bigint[]), public.save_job_requirements(bigint, jsonb, jsonb, boolean) to service_role;

-- ------------------------------------------------------------ Evidence-based Trust Score, beside today's score
-- Adds three signals to the existing engine and a "shadow" configuration. Members keep today's score until an admin publishes the new one.
do $p$
declare d text; n text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'scoring_signal_keys';
  if position('strong_skill_proofs' in d) = 0 then
    n := replace(d, '''has_github_username''', '''has_github_username'',''strong_skill_proofs'',''upheld_reports''');
    if n = d then raise exception 'signal key patch did not apply'; end if;
    execute n;
  end if;
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'score_signal' and p.prokind = 'f';
  if position('strong_skill_proofs' in d) = 0 then
    n := replace(d, 'else v := 0;', $x$when 'strong_skill_proofs' then
      select count(distinct e.skill_id) into v from public.evidence e where e.person_id = p_user and e.status = 'active' and e.strength >= 0.6
        and (e.expires_at is null or e.expires_at > now());
    when 'upheld_reports' then select count(*) into v from public.content_reports r where r.target_type = 'profile' and r.target_id = p_user::text and r.status = 'resolved';
    else v := 0;$x$);
    if n = d then raise exception 'score_signal patch did not apply'; end if;
    execute n;
  end if;
end $p$;

do $p$
declare per text; ver int; cfg jsonb := '{
 "cap_unverified": 399,
 "blocks": {
  "identity": {"label":"Identity","max":300,"base":0,"signals":[
    {"k":"kyc_verified","w":200,"c":"binary","cap":200,"tip":"Verify your identity."},
    {"k":"email_verified","w":50,"c":"binary","cap":50,"tip":"Confirm your email address."},
    {"k":"linkedin_linked","w":50,"c":"binary","cap":50,"tip":"Connect your LinkedIn account."}]},
  "work_history": {"label":"Work history","max":300,"base":0,"signals":[
    {"k":"employer_confirmations","w":100,"cap":240,"tip":"Ask an employer to confirm a job."},
    {"k":"experiences_count","w":20,"cap":60,"tip":"Add your work history."}]},
  "qualifications": {"label":"Qualifications","max":250,"base":0,"signals":[
    {"k":"strong_skill_proofs","w":40,"cap":200,"tip":"Take a supervised test or get a skill checked by a partner."},
    {"k":"links_certification","w":15,"cap":30,"tip":"Add a certificate."},
    {"k":"education_count","w":20,"cap":20,"tip":"Add your education."}]},
  "conduct": {"label":"Conduct","max":150,"base":150,"signals":[
    {"k":"spam_flag","w":-100,"c":"binary"},{"k":"upheld_reports","w":-75}]}},
 "badges": {"contributor":200,"trusted":400,"highly_trusted":600,"authority":800}}';
begin
  for per in select unnest(array['general','developer','business_development','marketer','operations']) loop
    if exists (select 1 from public.scoring_profiles where persona = per and notes like 'Evidence-based trust%') then continue; end if;
    select coalesce(max(version), 0) + 1 into ver from public.scoring_profiles where persona = per;
    insert into public.scoring_profiles (persona, version, status, config, notes, created_by)
    values (per, ver, case when not exists (select 1 from public.scoring_profiles where persona = per and status = 'shadow' and kind = 'platform') then 'shadow' else 'draft' end,
      cfg, 'Evidence-based trust: identity, work history, qualifications, conduct', 'platform');
  end loop;
end $p$;

-- Network, posts and code activity, 0 to 100. Shown on its own and never used to judge trust or fit.
create or replace function public.community_score(p_user uuid) returns int
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select least(100, round(
      least(35, 8 * ln(1 + public.score_signal(p_user, 'accepted_connections')))
    + least(25, 8 * ln(1 + public.score_signal(p_user, 'posts_90d')))
    + least(20, 6 * ln(1 + public.score_signal(p_user, 'post_engagement_90d')))
    + least(20, 5 * ln(1 + public.score_signal(p_user, 'github_recent_contributions')))))::int
$$;
revoke all on function public.community_score(uuid) from public, anon, authenticated;
grant execute on function public.community_score(uuid) to service_role;
