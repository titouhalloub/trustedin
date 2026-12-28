-- Phase 2 of the employment platform: one skill list in Arabic, French and English, evidence for every skill,
-- job requirements, member preferences and consent, and a queue of events for background work.
-- Browsers may read their own rows. Every write goes through a server route or a trigger.

-- ------------------------------------------------------------ skills
create table if not exists public.skill_nodes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) between 1 and 200),
  kind text not null default 'skill' check (kind in ('skill','language','tool','knowledge')),
  esco_uri text unique,
  half_life_months int not null default 36 check (half_life_months between 1 and 240),
  status text not null default 'active' check (status in ('active','proposed','merged','retired')),
  merged_into uuid references public.skill_nodes(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.skill_labels (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  lang text not null check (lang ~ '^[a-z]{2}$'),
  label text not null check (char_length(label) between 1 and 200),
  norm text generated always as (public.norm_text(label)) stored,
  preferred boolean not null default false,
  unique (skill_id, lang, label)
);
create index if not exists skill_labels_norm on public.skill_labels (norm);
create unique index if not exists skill_labels_one_preferred on public.skill_labels (skill_id, lang) where preferred;
create table if not exists public.skill_edges (
  from_id uuid not null references public.skill_nodes(id) on delete cascade,
  to_id uuid not null references public.skill_nodes(id) on delete cascade,
  kind text not null check (kind in ('broader','needed_before','similar')),
  weight numeric(3,2) not null default 0.5 check (weight > 0 and weight <= 1),
  status text not null default 'approved' check (status in ('suggested','approved','rejected')),
  source text not null default 'admin',
  primary key (from_id, to_id, kind),
  check (from_id <> to_id)
);
create index if not exists skill_edges_to on public.skill_edges (to_id, kind);
create table if not exists public.skill_level_guides (
  skill_id uuid references public.skill_nodes(id) on delete cascade,
  kind text not null default 'skill',
  level smallint not null check (level between 0 and 5),
  lang text not null check (lang in ('en','fr','ar')),
  description text not null check (char_length(description) <= 400)
);
create unique index if not exists skill_level_guides_one on public.skill_level_guides (coalesce(skill_id, '00000000-0000-0000-0000-000000000000'), kind, level, lang);
create table if not exists public.role_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint references public.organizations(id) on delete cascade, -- null: shared by everyone
  slug text,
  name text not null check (char_length(name) between 2 and 120),
  name_fr text, name_ar text,
  esco_uri text,
  family text,
  created_at timestamptz not null default now()
);
create unique index if not exists role_profiles_shared_slug on public.role_profiles (slug) where organization_id is null and slug is not null;
create unique index if not exists role_profiles_esco on public.role_profiles (esco_uri) where esco_uri is not null and organization_id is null;
create index if not exists role_profiles_org on public.role_profiles (organization_id);
create table if not exists public.role_requirements (
  role_profile_id uuid not null references public.role_profiles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  min_level numeric(2,1) not null check (min_level > 0 and min_level <= 5),
  importance smallint not null check (importance between 1 and 5),
  must_have boolean not null default false,
  primary key (role_profile_id, skill_id)
);

-- ------------------------------------------------------------ models, evidence, states, consent
create table if not exists public.model_versions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('skill_state','matching','trust','tna','recommendation')),
  version int not null,
  config jsonb not null default '{}'::jsonb,
  notes text,
  status text not null default 'active' check (status in ('draft','active','retired')),
  created_at timestamptz not null default now(),
  unique (kind, version)
);
create unique index if not exists model_versions_one_active on public.model_versions (kind) where status = 'active';
insert into public.model_versions (kind, version, config, notes) values
  ('skill_state', 1, '{"k":0.5,"endorsement_cap":0.3,"conflict_gap":2,"strong":0.6}', 'Level and confidence from evidence: strength x 0.5^(age / half-life).'),
  ('matching', 1, '{"skills":0.8,"experience":0.2,"must_have_confidence":0.6}', 'Fit range from job requirements and evidence.'),
  ('recommendation', 1, '{"max_per_employer":3}', 'Jobs, skills, careers and training.'),
  ('tna', 1, '{"small_gap":0.5,"large_gap":1.5}', 'Priority = people x average gap x importance x urgency.')
on conflict (kind, version) do nothing;

create or replace function public.evidence_strength(p_source text) returns numeric
language sql immutable parallel safe as $$
  select case p_source when 'assessment' then 1.0 when 'work_sample' then 0.9 when 'partner' then 0.8 when 'interview' then 0.7
    when 'manager' then 0.6 when 'certificate' then 0.4 when 'portfolio' then 0.4 when 'endorsement' then 0.15 when 'self' then 0.1 end
$$;

create table if not exists public.evidence (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete restrict,
  level numeric(2,1) not null check (level between 0 and 5),
  source text not null check (source in ('assessment','work_sample','partner','interview','manager','certificate','portfolio','endorsement','self')),
  strength numeric(3,2) not null check (strength between 0 and 1),
  issuer_org_id bigint references public.organizations(id) on delete set null,
  issuer_id uuid references public.profiles(id) on delete set null,
  observed_at timestamptz not null default now(),
  expires_at timestamptz,
  proof_ref text check (proof_ref is null or char_length(proof_ref) <= 500),
  origin text unique, -- the row this was made from, so an import can run twice
  replaces_id uuid references public.evidence(id) on delete set null,
  status text not null default 'active' check (status in ('active','replaced','withdrawn','disputed')),
  created_at timestamptz not null default now()
);
create index if not exists evidence_person on public.evidence (person_id, skill_id) where status = 'active';
create index if not exists evidence_expiry on public.evidence (expires_at) where status = 'active' and expires_at is not null;

-- What was observed is never rewritten. A correction is a new row that replaces the old one.
create or replace function public.evidence_is_append_only() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if (new.level, new.source, new.strength, new.person_id, new.observed_at) is distinct from (old.level, old.source, old.strength, old.person_id, old.observed_at) then
    raise exception 'EVIDENCE_IS_APPEND_ONLY';
  end if;
  return new;
end $$;
drop trigger if exists evidence_append_only on public.evidence;
create trigger evidence_append_only before update on public.evidence for each row execute function public.evidence_is_append_only();

create table if not exists public.skill_states (
  person_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  level numeric(3,2) not null, confidence numeric(3,2) not null,
  conflict boolean not null default false,
  model_id uuid not null references public.model_versions(id),
  computed_at timestamptz not null default now(),
  primary key (person_id, skill_id)
);
-- A log: the newest row for a person, purpose and organization is the answer in force.
create table if not exists public.consents (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('matching','development','fairness','research')),
  organization_id bigint references public.organizations(id) on delete cascade,
  granted boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists consents_latest on public.consents (person_id, purpose, organization_id, id desc);
create or replace function public.has_consent(p_person uuid, p_purpose text, p_org bigint default null) returns boolean
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select coalesce((select granted from public.consents where person_id = p_person and purpose = p_purpose
    and organization_id is not distinct from p_org order by id desc limit 1), false)
$$;

-- ------------------------------------------------------------ jobs and preferences
create table if not exists public.job_requirements (
  job_id bigint not null references public.jobs(id) on delete cascade,
  skill_id uuid not null references public.skill_nodes(id) on delete cascade,
  min_level numeric(2,1) not null check (min_level > 0 and min_level <= 5),
  importance smallint not null check (importance between 1 and 5),
  must_have boolean not null default false,
  reason text check (reason is null or char_length(reason) <= 300),
  primary key (job_id, skill_id)
);
-- Fixed rules of a job: {"work_country":"DZ","licence":"...","shifts":["night"],"places":["Algiers"],"remote":true}
alter table public.jobs add column if not exists fixed_rules jsonb not null default '{}'::jsonb;
alter table public.jobs add column if not exists internal_only boolean not null default false;

create table if not exists public.candidate_preferences (
  person_id uuid primary key references public.profiles(id) on delete cascade,
  roles text[] not null default '{}',
  places text[] not null default '{}',
  remote text not null default 'any' check (remote in ('any','remote','hybrid','on-site')),
  work_types text[] not null default '{}',
  shifts text[] not null default '{}',
  work_countries text[] not null default '{}',
  licences text[] not null default '{}',
  min_pay numeric check (min_pay is null or min_pay >= 0),
  pay_currency text, pay_period text check (pay_period is null or pay_period in ('hourly','monthly','annual')),
  available_from date,
  early_career boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ events
create table if not exists public.events (
  id bigint generated always as identity primary key,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','working','done','failed')),
  attempts int not null default 0,
  run_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists events_due on public.events (run_at) where status in ('pending','working');
create index if not exists events_failed on public.events (id desc) where status = 'failed';

create or replace function public.emit_event(p_type text, p_payload jsonb) returns void
language sql security definer set search_path to 'pg_catalog','public' as $$
  insert into public.events (type, payload) values (p_type, p_payload)
$$;
-- Two workers never get the same event. An event whose worker died is offered again after five minutes.
create or replace function public.claim_events(p_limit int default 50) returns setof public.events
language sql security definer set search_path to 'pg_catalog','public' as $$
  update public.events e set status = 'working', attempts = e.attempts + 1, run_at = now() + interval '5 minutes'
   where e.id in (select id from public.events where status in ('pending','working') and run_at <= now()
                  order by id limit least(greatest(p_limit, 1), 500) for update skip locked)
  returning e.*
$$;
create or replace function public.finish_event(p_id bigint, p_error text default null) returns void
language sql security definer set search_path to 'pg_catalog','public' as $$
  update public.events set
    status = case when p_error is null then 'done' when attempts >= 6 then 'failed' else 'pending' end,
    last_error = left(p_error, 500),
    finished_at = case when p_error is null then now() end,
    run_at = now() + case when p_error is null then interval '0' else (interval '1 minute' * power(3, least(attempts, 6))) end
  where id = p_id
$$;

create or replace function public.evidence_event() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status and new.skill_id is not distinct from old.skill_id and new.expires_at is not distinct from old.expires_at then return null; end if;
  end if;
  perform public.emit_event(case when tg_op = 'INSERT' then 'evidence.added' else 'evidence.changed' end,
    jsonb_build_object('person_id', new.person_id, 'skill_id', new.skill_id, 'evidence_id', new.id));
  return null;
end $$;
drop trigger if exists evidence_changed on public.evidence;
create trigger evidence_changed after insert or update on public.evidence for each row execute function public.evidence_event();

create or replace function public.job_event() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status::text = 'open' then
    if tg_op = 'UPDATE' then
      if old.status::text = 'open' then return null; end if;
    end if;
    perform public.emit_event('job.published', jsonb_build_object('job_id', new.id));
  end if;
  return null;
end $$;
drop trigger if exists job_published_event on public.jobs;
create trigger job_published_event after insert or update of status on public.jobs for each row execute function public.job_event();

create or replace function public.application_event() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then return null; end if;
  end if;
  perform public.emit_event('application.stage_changed', jsonb_build_object('job_id', new.job_id, 'person_id', new.candidate_id, 'stage', new.status));
  return null;
end $$;
drop trigger if exists application_stage_event on public.job_applications;
create trigger application_stage_event after insert or update of status on public.job_applications for each row execute function public.application_event();

-- ------------------------------------------------------------ names to skills
create or replace function public.resolve_skill(p_name text) returns uuid
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select coalesce(n.merged_into, n.id)
    from public.skill_labels l join public.skill_nodes n on n.id = l.skill_id
   where n.status <> 'retired' and l.norm in (public.norm_text(p_name),
     public.norm_text((select a.canonical from public.skill_aliases a where a.alias = lower(btrim(p_name)))))
   order by (n.status = 'active') desc, (l.norm = public.norm_text(p_name)) desc, l.preferred desc, n.created_at, n.id limit 1
$$;
-- Same, but a name nobody has used before becomes a proposed skill that an admin can approve, rename or merge.
create or replace function public.resolve_or_propose_skill(p_name text, p_kind text default 'skill') returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid := public.resolve_skill(p_name); v_norm text := left(public.norm_text(p_name), 120); v_lang text;
begin
  if v is not null or v_norm = '' then return v; end if;
  insert into public.skill_nodes (slug, kind, status) values ('local:' || v_norm, p_kind, 'proposed')
    on conflict (slug) do update set slug = excluded.slug returning id into v;
  v_lang := case when ascii(v_norm) between 1536 and 1791 then 'ar' else 'en' end;
  insert into public.skill_labels (skill_id, lang, label, preferred) values (v, v_lang, left(btrim(p_name), 120), true) on conflict do nothing;
  return v;
end $$;

-- Search and recruiter scoring already call norm_skill. Going through the labels makes "Excel", "إكسل" and an old alias one skill.
create or replace function public.norm_skill(t text) returns text
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select coalesce((select 'skill:' || r from public.resolve_skill(t) r),
    (select a.canonical from public.skill_aliases a where a.alias = lower(btrim(t))), public.norm_text(t))
$$;

create or replace function public.level_from_text(p_level text) returns numeric
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select case
    when l ~ '^(native|natif|c1|c2)' then 5 when l ~ '^b2' then 4 when l ~ '^b1' then 3 when l ~ '^a2' then 2 when l ~ '^a1' then 1
    when l ~ '^\d{1,3}(\.\d+)?\s*%' then least(5, round(substring(l from '^\d{1,3}(?:\.\d+)?')::numeric / 20, 1))
    when l ~ '^[0-5](\.\d)?(\s*/\s*5)?$' then substring(l from '^[0-5](?:\.\d)?')::numeric
    else 3 end
  from (select lower(btrim(coalesce(p_level, ''))) l) x
$$;

-- ------------------------------------------------------------ today's data becomes evidence
create or replace function public.skill_row_to_evidence() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid;
begin
  if tg_op = 'DELETE' then
    update public.evidence set status = 'withdrawn' where origin = 'skills:' || old.id and status = 'active';
    return null;
  end if;
  v := public.resolve_or_propose_skill(new.name);
  if v is not null and exists (select 1 from public.profiles where id = new.user_id) then
    insert into public.evidence (person_id, skill_id, level, source, strength, origin)
    values (new.user_id, v, 3, 'self', public.evidence_strength('self'), 'skills:' || new.id) on conflict (origin) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists skills_to_evidence on public.skills;
create trigger skills_to_evidence after insert or delete on public.skills for each row execute function public.skill_row_to_evidence();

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
  insert into public.evidence (person_id, skill_id, level, source, strength, issuer_org_id, observed_at, proof_ref, origin)
  values (new.candidate_id, v, public.level_from_text(new.level), 'partner', public.evidence_strength('partner'), new.partner_org_id, new.created_at, new.title, 'credential:' || new.id)
  on conflict (origin) do nothing;
  return null;
end $$;
drop trigger if exists credentials_to_evidence on public.partner_credentials;
create trigger credentials_to_evidence after insert or update of revoked_at on public.partner_credentials for each row execute function public.credential_to_evidence();

create or replace function public.endorsement_to_evidence() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid;
begin
  if tg_op = 'DELETE' then update public.evidence set status = 'withdrawn' where origin = 'endorsement:' || old.id and status = 'active'; return null; end if;
  if new.skill is null then return null; end if;
  v := public.resolve_or_propose_skill(new.skill);
  if v is null then return null; end if;
  insert into public.evidence (person_id, skill_id, level, source, strength, issuer_id, observed_at, origin)
  values (new.endorsee_id, v, 3, 'endorsement', public.evidence_strength('endorsement'), new.endorser_id, new.created_at, 'endorsement:' || new.id) on conflict (origin) do nothing;
  return null;
end $$;
drop trigger if exists endorsements_to_evidence on public.endorsements;
create trigger endorsements_to_evidence after insert or delete on public.endorsements for each row execute function public.endorsement_to_evidence();

-- ------------------------------------------------------------ access
do $$ declare t text; begin
  foreach t in array array['skill_nodes','skill_labels','skill_edges','skill_level_guides','role_profiles','role_requirements','model_versions',
    'evidence','skill_states','consents','job_requirements','candidate_preferences','events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['skill_nodes','skill_labels','skill_edges','skill_level_guides','model_versions'] loop
    execute format('drop policy if exists "members read" on public.%I', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['evidence','skill_states','consents','candidate_preferences'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for select to authenticated using (person_id = (select auth.uid()))', t);
  end loop;
end $$;
drop policy if exists "shared or own organization" on public.role_profiles;
create policy "shared or own organization" on public.role_profiles for select to authenticated
  using (organization_id is null or public.org_role(organization_id) in ('owner','recruiter','viewer'));
drop policy if exists "with the role" on public.role_requirements;
create policy "with the role" on public.role_requirements for select to authenticated
  using (exists (select 1 from public.role_profiles r where r.id = role_profile_id)); -- role_profiles applies its own rule here
drop policy if exists "with the job" on public.job_requirements;
create policy "with the job" on public.job_requirements for select to authenticated
  using (exists (select 1 from public.jobs j where j.id = job_id));
-- events: no policy, server only.

revoke all on function public.emit_event(text, jsonb), public.claim_events(int), public.finish_event(bigint, text), public.has_consent(uuid, text, bigint),
  public.resolve_or_propose_skill(text, text), public.evidence_event(), public.job_event(), public.application_event(), public.evidence_is_append_only(),
  public.skill_row_to_evidence(), public.credential_to_evidence(), public.endorsement_to_evidence() from public, anon, authenticated;
grant execute on function public.claim_events(int), public.finish_event(bigint, text), public.has_consent(uuid, text, bigint),
  public.resolve_or_propose_skill(text, text), public.emit_event(text, jsonb) to service_role;
revoke all on function public.resolve_skill(text) from public, anon;
grant execute on function public.resolve_skill(text) to authenticated, service_role;
