-- Phases 4 and 5 of the employment platform: training needs, learning plans, internal moves, workforce plans, onboarding, pay and employer trust.

-- Someone a company links with is a candidate or an employee. Employees accept the link themselves, as candidates already do.
alter table public.org_member_links add column if not exists relation text not null default 'candidate';
alter table public.org_member_links drop constraint if exists org_member_links_relation_check;
alter table public.org_member_links add constraint org_member_links_relation_check check (relation in ('candidate','employee'));
alter table public.org_member_links add column if not exists team text check (team is null or char_length(team) <= 80);
alter table public.org_member_links add column if not exists role_profile_id uuid references public.role_profiles(id) on delete set null;

create table if not exists public.learning_items (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint references public.organizations(id) on delete cascade, -- null: open to everyone
  title text not null check (char_length(title) between 3 and 200),
  provider text check (provider is null or char_length(provider) <= 120),
  url text check (url is null or (url ~* '^https://' and char_length(url) <= 500)),
  lang text not null default 'en' check (lang in ('en','fr','ar')),
  method text not null default 'course' check (method in ('practice','coaching','course','programme','reading')),
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  level_from numeric(2,1) not null default 0 check (level_from between 0 and 5),
  level_to numeric(2,1) not null check (level_to between 0 and 5),
  hours numeric not null default 1 check (hours > 0 and hours <= 2000),
  cost numeric not null default 0 check (cost >= 0), currency text,
  sponsored boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (level_to > level_from)
);
create index if not exists learning_items_skill on public.learning_items (skill_id);
create table if not exists public.tna_cycles (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 120),
  goal text not null check (char_length(goal) between 5 and 500),
  measure text check (measure is null or char_length(measure) <= 200),
  measure_before numeric, measure_after numeric,
  team text, budget numeric check (budget is null or budget >= 0), currency text,
  cost numeric check (cost is null or cost >= 0), benefit numeric check (benefit is null or benefit >= 0),
  status text not null default 'open' check (status in ('open','closed')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), closed_at timestamptz
);
create index if not exists tna_cycles_org on public.tna_cycles (organization_id);
create table if not exists public.tna_gaps (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.tna_cycles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  people int not null check (people >= 0),
  person_ids uuid[] not null default '{}',
  avg_gap numeric(3,2) not null check (avg_gap >= 0),
  importance smallint not null check (importance between 1 and 5),
  urgency numeric(2,1) not null default 1 check (urgency in (1, 1.5, 2)),
  priority numeric generated always as (people * avg_gap * importance * urgency) stored,
  unknown_people int not null default 0, -- no evidence yet: check first, do not train
  cause text not null default 'unchecked' check (cause in ('unchecked','skill','tools','process','motivation','workload')),
  method text check (method is null or method in ('practice','coaching','course','programme','move','hire','fix_work')),
  note text check (note is null or char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  unique (cycle_id, skill_id)
);
create table if not exists public.learning_plans (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  organization_id bigint references public.organizations(id) on delete cascade, -- null: the member's own plan
  cycle_id uuid references public.tna_cycles(id) on delete set null,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  item_id uuid references public.learning_items(id) on delete set null,
  level_before numeric(3,2), target_level numeric(2,1) not null check (target_level between 0 and 5), level_after numeric(3,2),
  -- "completed" means the course is finished. Only new evidence makes a plan "proven".
  status text not null default 'planned' check (status in ('planned','started','completed','proven','cancelled')),
  due_on date, completed_at timestamptz,
  check_30 smallint check (check_30 between 1 and 5), check_90 smallint check (check_90 between 1 and 5),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists learning_plans_one_open on public.learning_plans (person_id, skill_id, coalesce(organization_id, 0)) where status in ('planned','started','completed');
create index if not exists learning_plans_cycle on public.learning_plans (cycle_id);

create table if not exists public.workforce_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  role_profile_id uuid not null references public.role_profiles(id) on delete cascade,
  needed_by date not null,
  needed int not null check (needed between 0 and 100000),
  expected_leavers int not null default 0 check (expected_leavers >= 0),
  train int not null default 0 check (train >= 0), move int not null default 0 check (move >= 0),
  hire int not null default 0 check (hire >= 0), contract int not null default 0 check (contract >= 0),
  note text check (note is null or char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  unique (organization_id, role_profile_id, needed_by)
);
create table if not exists public.onboarding_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  job_id bigint references public.jobs(id) on delete set null,
  starts_on date not null,
  tasks jsonb not null default '[]'::jsonb, -- [{"id","day":30|60|90,"title","skill_id","done"}]
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, person_id)
);
create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 120),
  kind text not null check (kind in ('internship','graduate','school')),
  starts_on date, ends_on date,
  created_at timestamptz not null default now()
);
create table if not exists public.cohort_members (
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  person_id uuid not null references public.profiles(id) on delete cascade,
  primary key (cohort_id, person_id)
);
create table if not exists public.pay_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  role_profile_id uuid not null references public.role_profiles(id) on delete cascade,
  country text not null check (country ~ '^[A-Z]{2}$'),
  seniority text not null check (seniority in ('junior','mid-level','senior','lead','director')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  period text not null check (period in ('hourly','monthly','annual')),
  pay_min numeric not null check (pay_min > 0), pay_max numeric not null,
  updated_at timestamptz not null default now(),
  check (pay_max >= pay_min),
  unique (organization_id, role_profile_id, country, seniority, currency, period)
);
-- A range is only returned when at least five employers gave one, so no single company can be recognised.
create or replace function public.pay_ranges(p_role uuid default null) returns table (role_profile_id uuid, country text, seniority text, currency text, period text, employers bigint, low numeric, middle numeric, high numeric)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select r.role_profile_id, r.country, r.seniority, r.currency, r.period, count(distinct r.organization_id),
    percentile_cont(0.25) within group (order by (r.pay_min + r.pay_max) / 2)::numeric,
    percentile_cont(0.5) within group (order by (r.pay_min + r.pay_max) / 2)::numeric,
    percentile_cont(0.75) within group (order by (r.pay_min + r.pay_max) / 2)::numeric
  from public.pay_reports r join public.organizations o on o.id = r.organization_id
  where (p_role is null or r.role_profile_id = p_role) and o.customer_status = 'active'
  group by 1, 2, 3, 4, 5 having count(distinct r.organization_id) >= 5
$$;
create table if not exists public.employer_complaints (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  person_id uuid references public.profiles(id) on delete set null,
  job_id bigint references public.jobs(id) on delete set null,
  kind text not null check (kind in ('no_reply','false_job','asked_for_money','unfair_treatment','other')),
  detail text not null check (char_length(btrim(detail)) between 10 and 2000),
  status text not null default 'open' check (status in ('open','upheld','dismissed')),
  decided_by uuid references public.profiles(id) on delete set null, decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists employer_complaints_one_open on public.employer_complaints (organization_id, person_id) where status = 'open';

-- Figures come from what the employer did, not from what it says about itself.
create or replace function public.employer_trust(p_org bigint) returns jsonb
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  with j as (select id, salary_min, salary_max, created_at from public.jobs where organization_id = p_org and not internal_only and status::text <> 'draft'),
  a as (select ja.job_id, ja.candidate_id, ja.status, ja.created_at from public.job_applications ja join j on j.id = ja.job_id),
  first_move as (
    select a.job_id, a.candidate_id, min(e.created_at) - min(a.created_at) as waited
    from a join public.events e on e.type = 'application.stage_changed' and (e.payload->>'job_id')::bigint = a.job_id
      and (e.payload->>'person_id')::uuid = a.candidate_id and e.payload->>'stage' <> 'applied'
    group by 1, 2)
  select jsonb_build_object(
    'jobs', (select count(*) from j),
    'jobs_with_pay', (select count(*) from j where coalesce(salary_min, salary_max) is not null),
    'applications', (select count(*) from a),
    'answered', (select count(*) from a where status <> 'applied'),
    'reply_days', (select round((percentile_cont(0.5) within group (order by extract(epoch from waited) / 86400))::numeric, 1) from first_move having count(*) >= 5),
    'jobs_with_hire', (select count(distinct job_id) from a where status = 'hired'),
    'upheld_complaints', (select count(*) from public.employer_complaints where organization_id = p_org and status = 'upheld'))
$$;

-- What employers ask for against what members can show, by skill. Small numbers are left out.
create or replace function public.market_view(p_days int default 90) returns table (skill_id uuid, jobs_now bigint, jobs_before bigint, members bigint, courses bigint)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select r.skill_id,
    count(distinct r.job_id) filter (where j.created_at > now() - make_interval(days => p_days)),
    count(distinct r.job_id) filter (where j.created_at <= now() - make_interval(days => p_days) and j.created_at > now() - make_interval(days => 2 * p_days)),
    (select count(*) from public.skill_states s where s.skill_id = r.skill_id and s.level >= 3),
    (select count(*) from public.learning_items l where l.skill_id = r.skill_id and l.organization_id is null)
  from public.job_requirements r join public.jobs j on j.id = r.job_id
  where not j.internal_only
  group by r.skill_id having count(distinct j.id) >= 5
$$;

-- ------------------------------------------------------------ internal jobs
create or replace function public.can_see_internal_job(p_org bigint, p_recruiter uuid) returns boolean
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select coalesce(p_recruiter = (select auth.uid()), false)
    or exists (select 1 from public.user_organizations u where u.organization_id = p_org and u.user_id = (select auth.uid()) and u.status = 'approved')
    or exists (select 1 from public.org_member_links l where l.organization_id = p_org and l.user_id = (select auth.uid()) and l.status = 'accepted' and l.relation = 'employee')
$$;
revoke all on function public.can_see_internal_job(bigint, uuid) from public;
grant execute on function public.can_see_internal_job(bigint, uuid) to anon, authenticated, service_role;
drop policy if exists "internal jobs stay inside" on public.jobs;
create policy "internal jobs stay inside" on public.jobs as restrictive for select to anon, authenticated
  using (not internal_only or public.can_see_internal_job(organization_id, recruiter_id));

create or replace function public.learning_event() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status is distinct from old.status and new.status = 'completed' then
    perform public.emit_event('learning.completed', jsonb_build_object('plan_id', new.id, 'person_id', new.person_id, 'skill_id', new.skill_id));
  end if;
  return null;
end $$;
drop trigger if exists learning_completed_event on public.learning_plans;
create trigger learning_completed_event after update of status on public.learning_plans for each row execute function public.learning_event();

-- ------------------------------------------------------------ access
do $$ declare t text; begin
  foreach t in array array['learning_items','tna_cycles','tna_gaps','learning_plans','workforce_plans','onboarding_plans','cohorts','cohort_members','pay_reports','employer_complaints'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['learning_plans','onboarding_plans'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for select to authenticated using (person_id = (select auth.uid()))', t);
  end loop;
end $$;
revoke all on function public.pay_ranges(uuid), public.employer_trust(bigint), public.market_view(int), public.learning_event() from public, anon, authenticated;
grant execute on function public.pay_ranges(uuid), public.employer_trust(bigint), public.market_view(int) to service_role;
