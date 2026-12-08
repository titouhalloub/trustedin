-- Configurable Trust Score engine: versioned scoring profiles per professional type,
-- endorsements, portfolio/certification links, admin RPCs, and agent-safe RPCs.

alter table public.profiles add column if not exists persona text not null default 'general'
  check (persona in ('general','developer','business_development','marketer','operations'));

create table if not exists public.endorsements (
  id uuid primary key default gen_random_uuid(),
  endorser_id uuid not null references public.profiles(id) on delete cascade,
  endorsee_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('endorsement','recommendation')),
  skill text check (skill is null or char_length(skill) <= 60),
  body text check (body is null or char_length(body) <= 600),
  created_at timestamptz not null default now(),
  check (endorser_id <> endorsee_id)
);
create unique index if not exists endorsements_unique on public.endorsements (endorser_id, endorsee_id, kind, coalesce(skill, ''));
alter table public.endorsements enable row level security;
drop policy if exists "Endorsements are readable" on public.endorsements;
create policy "Endorsements are readable" on public.endorsements for select to authenticated using (true);
drop policy if exists "Connected users can endorse" on public.endorsements;
create policy "Connected users can endorse" on public.endorsements for insert to authenticated
  with check (endorser_id = (select auth.uid()) and exists (
    select 1 from public.connections c where c.status = 'accepted'
      and ((c.requester_id = endorser_id and c.addressee_id = endorsee_id)
        or (c.requester_id = endorsee_id and c.addressee_id = endorser_id))));
drop policy if exists "Endorsers can delete their own" on public.endorsements;
create policy "Endorsers can delete their own" on public.endorsements for delete to authenticated
  using (endorser_id = (select auth.uid()));

create table if not exists public.profile_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('portfolio','certification','case_study')),
  title text not null check (char_length(title) between 2 and 120),
  url text not null check (url ~* '^https://' and char_length(url) <= 500),
  issuer text check (issuer is null or char_length(issuer) <= 120),
  created_at timestamptz not null default now()
);
alter table public.profile_links enable row level security;
drop policy if exists "Links are readable" on public.profile_links;
create policy "Links are readable" on public.profile_links for select to authenticated using (true);
drop policy if exists "Users manage their own links" on public.profile_links;
create policy "Users manage their own links" on public.profile_links for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.scoring_profiles (
  id uuid primary key default gen_random_uuid(),
  persona text not null check (persona in ('general','developer','business_development','marketer','operations')),
  version integer not null,
  status text not null check (status in ('draft','shadow','active','archived')),
  config jsonb not null,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  unique (persona, version)
);
create unique index if not exists scoring_one_active on public.scoring_profiles (persona) where status = 'active';
create unique index if not exists scoring_one_shadow on public.scoring_profiles (persona) where status = 'shadow';

create table if not exists public.scoring_audit_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.scoring_proposals (
  id uuid primary key default gen_random_uuid(),
  persona text not null,
  proposed_config jsonb not null,
  rationale text not null,
  backtest jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_by text not null,
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  draft_id uuid
);
create table if not exists public.scoring_reports (
  id uuid primary key default gen_random_uuid(),
  summary jsonb not null,
  body text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_scoring_admin() returns boolean
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
$$;

do $$ declare t text; begin
  foreach t in array array['scoring_profiles','scoring_audit_log','scoring_proposals','scoring_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Admins read" on public.%I', t);
    execute format('create policy "Admins read" on public.%I for select to authenticated using (public.is_scoring_admin())', t);
  end loop;
end $$;

alter table public.trust_score_breakdowns
  add column if not exists persona text,
  add column if not exists config_id uuid,
  add column if not exists shadow_total integer;

-- ---------------------------------------------------------------- signals
create or replace function public.scoring_signal_keys() returns text[] language sql immutable as $$
  select array['email_verified','linkedin_linked','github_linked','kyc_verified','employer_confirmations',
    'github_merged_prs','github_recent_contributions','github_stars','github_original_repos',
    'network_weighted','accepted_connections','endorsements_received','recommendations_received',
    'noted_requests','acceptance_rate','posts_90d','post_engagement_90d','spam_flag','idle_days_over_14',
    'links_portfolio','links_certification','links_case_study','skills_count','experiences_count','education_count',
    'has_avatar','has_headline','has_bio','has_location','has_industry','has_3_skills','has_language',
    'has_banner','has_years_experience','has_github_username']
$$;

create or replace function public.score_signal(p_user uuid, k text) returns numeric
language plpgsql stable security definer set search_path to 'pg_catalog','public','auth' as $$
declare v numeric; p public.profiles%rowtype; v2 numeric; last_act timestamptz;
begin
  select * into p from public.profiles where id = p_user;
  if not found then return 0; end if;
  case k
    when 'email_verified' then select (email_confirmed_at is not null)::int into v from auth.users where id = p_user;
    when 'linkedin_linked' then select (exists (select 1 from auth.identities where user_id = p_user and provider in ('linkedin','linkedin_oidc')))::int into v;
    when 'github_linked' then select (exists (select 1 from public.github_profiles where id = p_user))::int into v;
    when 'kyc_verified' then v := (p.verification_level = 'verified')::int;
    when 'employer_confirmations' then
      select count(distinct verifier_id) into v from public.professional_verifications
        where candidate_id = p_user and status = 'approved' and verifier_id <> p_user;
    when 'github_merged_prs' then select merged_prs into v from public.github_profiles where id = p_user;
    when 'github_recent_contributions' then select recent_contributions into v from public.github_profiles where id = p_user;
    when 'github_stars' then select total_stars into v from public.github_profiles where id = p_user;
    when 'github_original_repos' then select original_repos into v from public.github_profiles where id = p_user;
    when 'accepted_connections' then
      select count(*) into v from public.connections c where c.status = 'accepted' and p_user in (c.requester_id, c.addressee_id);
    when 'network_weighted' then
      select (select count(*) from public.connections c where c.status = 'accepted' and p_user in (c.requester_id, c.addressee_id)) * 3
           + (select count(*) from public.follows f where f.following_id = p_user) * 1.5 into v;
    when 'endorsements_received', 'recommendations_received' then
      select count(distinct e.endorser_id) into v from public.endorsements e
        where e.endorsee_id = p_user
          and e.kind = case k when 'endorsements_received' then 'endorsement' else 'recommendation' end
          and exists (select 1 from public.connections c where c.status = 'accepted'
                      and ((c.requester_id = e.endorser_id and c.addressee_id = p_user)
                        or (c.requester_id = p_user and c.addressee_id = e.endorser_id)));
    when 'noted_requests' then
      select count(*) into v from public.connections where requester_id = p_user and note is not null and char_length(btrim(note)) >= 10;
    when 'acceptance_rate' then
      select case when count(*) >= 3 then count(*) filter (where status = 'accepted')::numeric / count(*) else 0 end
        into v from public.connections where requester_id = p_user;
    when 'spam_flag' then
      select (count(*) filter (where created_at > now() - interval '7 days') > 30 and count(*) > 0
              and count(*) filter (where status = 'accepted')::numeric / count(*) < 0.10)::int
        into v from public.connections where requester_id = p_user;
    when 'posts_90d' then
      select count(*) into v from public.posts where author_id = p_user and created_at > now() - interval '90 days';
    when 'post_engagement_90d' then
      select count(*) into v from public.post_likes l join public.posts po on po.id = l.post_id
        where po.author_id = p_user and l.user_id <> p_user and l.created_at > now() - interval '90 days';
      select count(*) into v2 from public.post_comments c join public.posts po on po.id = c.post_id
        where po.author_id = p_user and c.user_id <> p_user and c.created_at > now() - interval '90 days';
      v := coalesce(v, 0) + coalesce(v2, 0);
    when 'idle_days_over_14' then
      select greatest((select last_sign_in_at from auth.users where id = p_user),
                      (select max(created_at) from public.posts where author_id = p_user),
                      (select max(created_at) from public.connections where requester_id = p_user)) into last_act;
      v := greatest(0, floor(extract(epoch from (now() - coalesce(last_act, p.created_at))) / 86400 - 14));
    when 'links_portfolio' then select count(*) into v from public.profile_links where user_id = p_user and kind = 'portfolio';
    when 'links_certification' then select count(*) into v from public.profile_links where user_id = p_user and kind = 'certification';
    when 'links_case_study' then select count(*) into v from public.profile_links where user_id = p_user and kind = 'case_study';
    when 'skills_count' then
      select greatest((select count(*) from public.skills where user_id = p_user), coalesce(array_length(p.tags, 1), 0)) into v;
    when 'experiences_count' then select count(*) into v from public.experiences where user_id = p_user;
    when 'education_count' then select count(*) into v from public.education where user_id = p_user;
    when 'has_avatar' then v := (coalesce(p.avatar_url, '') <> '')::int;
    when 'has_headline' then v := (char_length(coalesce(p.headline, '')) >= 10)::int;
    when 'has_bio' then v := (char_length(coalesce(p.bio, '')) >= 80)::int;
    when 'has_location' then v := (coalesce(p.location, '') <> '')::int;
    when 'has_industry' then v := (coalesce(p.industry, '') <> '')::int;
    when 'has_3_skills' then
      select (greatest((select count(*) from public.skills where user_id = p_user), coalesce(array_length(p.tags, 1), 0)) >= 3)::int into v;
    when 'has_language' then v := (coalesce(array_length(p.languages, 1), 0) >= 1)::int;
    when 'has_banner' then v := (coalesce(p.banner_url, '') <> '')::int;
    when 'has_years_experience' then v := (p.years_experience is not null)::int;
    when 'has_github_username' then
      select ((coalesce(p.github_username, '') <> '') or exists (select 1 from public.github_profiles where id = p_user))::int into v;
    else v := 0;
  end case;
  return coalesce(v, 0);
end $$;

-- ------------------------------------------------------------ evaluation
create or replace function public.evaluate_scoring_config(p_user uuid, p_cfg jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog','public','auth' as $$
declare
  b record; s jsonb; v numeric; w numeric; cap numeric; pts numeric; bsum numeric; bmax numeric;
  bscore int; tips jsonb; blocks jsonb := '{}'::jsonb; total int := 0; capv int; capped boolean := false;
  verified boolean; badges jsonb := coalesce(p_cfg->'badges', '{}'::jsonb); badge text;
begin
  for b in select key, value from jsonb_each(p_cfg->'blocks') loop
    bmax := (b.value->>'max')::numeric;
    bsum := coalesce((b.value->>'base')::numeric, 0);
    tips := '[]'::jsonb;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      v := public.score_signal(p_user, s->>'k');
      w := (s->>'w')::numeric;
      cap := nullif(s->>'cap', '')::numeric;
      pts := case coalesce(s->>'c', 'linear')
               when 'binary' then case when v > 0 then w else 0 end
               when 'log' then w * ln(1 + greatest(v, 0))
               else w * v end;
      if cap is not null and w >= 0 then pts := least(pts, cap); end if;
      bsum := bsum + pts;
      if w > 0 and pts < coalesce(cap, w) and s->>'tip' is not null then tips := tips || to_jsonb(s->>'tip'); end if;
    end loop;
    bscore := greatest(0, least(bmax, round(bsum)));
    total := total + bscore;
    blocks := blocks || jsonb_build_object(b.key, jsonb_build_object(
      'score', bscore, 'max', bmax, 'tips', tips, 'label', coalesce(b.value->>'label', b.key)));
  end loop;
  verified := public.score_signal(p_user, 'kyc_verified') > 0;
  capv := least(399, coalesce((p_cfg->>'cap_unverified')::int, 399));
  if not verified and total > capv then total := capv; capped := true; end if;
  total := greatest(0, least(1000, total));
  badge := case
    when total >= coalesce((badges->>'authority')::int, 800) then 'Authority'
    when total >= coalesce((badges->>'highly_trusted')::int, 600) then 'Highly Trusted'
    when total >= coalesce((badges->>'trusted')::int, 400) then 'Trusted'
    when total >= coalesce((badges->>'contributor')::int, 200) then 'Contributor'
    else 'Newcomer' end;
  return jsonb_build_object('total', total, 'capped', capped, 'blocks', blocks, 'badge', badge);
end $$;

create or replace function public.validate_scoring_config(cfg jsonb) returns text
language plpgsql immutable as $$
declare b record; s jsonb; msum numeric := 0; w numeric; keys text[] := public.scoring_signal_keys();
begin
  if cfg is null or jsonb_typeof(cfg->'blocks') <> 'object' then return 'config.blocks must be an object'; end if;
  if cfg->>'cap_unverified' is not null and (cfg->>'cap_unverified')::int > 399 then return 'cap_unverified cannot exceed 399'; end if;
  for b in select key, value from jsonb_each(cfg->'blocks') loop
    if (b.value->>'max') is null or (b.value->>'max')::numeric <= 0 then return format('block %s needs a positive max', b.key); end if;
    msum := msum + (b.value->>'max')::numeric;
    if jsonb_typeof(b.value->'signals') <> 'array' then return format('block %s needs a signals array', b.key); end if;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      if not (s->>'k' = any (keys)) then return format('unknown signal %s', s->>'k'); end if;
      w := (s->>'w')::numeric;
      if w is null or w < -150 or w > 400 then return format('weight of %s out of range', s->>'k'); end if;
      if coalesce(s->>'c', 'linear') not in ('binary','linear','log') then return format('bad curve for %s', s->>'k'); end if;
    end loop;
  end loop;
  if msum > 1000 then return 'block maxima must sum to at most 1000'; end if;
  return null;
end $$;

create or replace function public.check_proposal_bounds(base jsonb, prop jsonb) returns text
language plpgsql immutable as $$
declare r record; pw numeric; pm numeric;
begin
  if coalesce(base->>'cap_unverified', '399') <> coalesce(prop->>'cap_unverified', '399') then return 'cap_unverified is immutable for the agent'; end if;
  if coalesce(base->'badges', '{}'::jsonb) <> coalesce(prop->'badges', '{}'::jsonb) then return 'badge thresholds are immutable for the agent'; end if;
  for r in select b.key bk, s->>'k' k, (s->>'w')::numeric w
           from jsonb_each(base->'blocks') b, jsonb_array_elements(b.value->'signals') s loop
    select (s2->>'w')::numeric into pw from jsonb_array_elements(prop->'blocks'->r.bk->'signals') s2 where s2->>'k' = r.k limit 1;
    if pw is null then return format('signal %s/%s cannot be removed by the agent', r.bk, r.k); end if;
    if abs(pw - r.w) > greatest(abs(r.w) * 0.2, 1) then return format('weight of %s/%s changes by more than 20%%', r.bk, r.k); end if;
    if r.k = 'kyc_verified' and pw < r.w then return 'the identity verification weight cannot decrease'; end if;
  end loop;
  for r in select key bk, (value->>'max')::numeric m from jsonb_each(base->'blocks') loop
    pm := (prop->'blocks'->r.bk->>'max')::numeric;
    if pm is null or abs(pm - r.m) > greatest(r.m * 0.2, 1) then return format('block %s max changes by more than 20%%', r.bk); end if;
  end loop;
  if (select count(*) from jsonb_object_keys(prop->'blocks')) <> (select count(*) from jsonb_object_keys(base->'blocks')) then
    return 'the agent cannot add or remove blocks';
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- refresh
create or replace function public.refresh_trust_score(p_id uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public','auth' as $$
declare
  p public.profiles%rowtype; sp public.scoring_profiles%rowtype; sh public.scoring_profiles%rowtype;
  r jsonb; total int; old_total int; old_exists boolean; shadow_total int;
begin
  select * into p from public.profiles where id = p_id;
  if not found then return; end if;
  select * into sp from public.scoring_profiles where status = 'active' and persona = p.persona;
  if not found then select * into sp from public.scoring_profiles where status = 'active' and persona = 'general'; end if;
  if not found then return; end if;
  r := public.evaluate_scoring_config(p_id, sp.config);
  total := (r->>'total')::int;
  select * into sh from public.scoring_profiles where status = 'shadow' and persona = p.persona;
  if found then shadow_total := (public.evaluate_scoring_config(p_id, sh.config)->>'total')::int; end if;

  select exists (select 1 from public.trust_score_breakdowns where user_id = p_id) into old_exists;
  old_total := coalesce(p.trust_score, 0);
  update public.profiles set trust_score = total, badge_level = r->>'badge' where id = p_id;
  insert into public.trust_score_breakdowns as b (user_id, version, total, capped, blocks, computed_at, persona, config_id, shadow_total)
    values (p_id, sp.version, total, (r->>'capped')::boolean, r->'blocks', now(), p.persona, sp.id, shadow_total)
    on conflict (user_id) do update set version = excluded.version, total = excluded.total, capped = excluded.capped,
      blocks = excluded.blocks, computed_at = now(), persona = excluded.persona, config_id = excluded.config_id,
      shadow_total = excluded.shadow_total;
  if total <> old_total or not old_exists then
    insert into public.score_history (user_id, reason, delta, new_score, details)
      values (p_id, (case when old_exists then 'engagement_quality' else 'initial_calculation' end)::score_change_reason,
              total - old_total, total, jsonb_build_object('version', sp.version, 'persona', sp.persona, 'capped', (r->>'capped')::boolean));
  end if;
end $$;

-- ------------------------------------------------------------ backtest
create or replace function public.scoring_backtest(p_cfg jsonb, p_persona text) returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog','public','auth' as $$
declare r record; scope text := 'persona'; n int := 0; up int := 0; down int := 0; badge_ch int := 0;
        sum_delta numeric := 0; max_abs int := 0; ev jsonb; nt int; sample jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from public.profiles where persona = p_persona) then scope := 'all users'; end if;
  for r in select id, trust_score, badge_level from public.profiles
           where scope = 'all users' or persona = p_persona loop
    ev := public.evaluate_scoring_config(r.id, p_cfg);
    nt := (ev->>'total')::int;
    n := n + 1; sum_delta := sum_delta + (nt - coalesce(r.trust_score, 0));
    if nt > coalesce(r.trust_score, 0) then up := up + 1; elsif nt < coalesce(r.trust_score, 0) then down := down + 1; end if;
    if (ev->>'badge') is distinct from r.badge_level then badge_ch := badge_ch + 1; end if;
    max_abs := greatest(max_abs, abs(nt - coalesce(r.trust_score, 0)));
    if n <= 5 then sample := sample || jsonb_build_object('old', r.trust_score, 'new', nt); end if;
  end loop;
  return jsonb_build_object('scope', scope, 'users', n, 'avg_delta', case when n = 0 then 0 else round(sum_delta / n, 1) end,
    'moved_up', up, 'moved_down', down, 'badge_changes', badge_ch, 'max_abs_delta', max_abs, 'sample', sample);
end $$;

-- ----------------------------------------------------------- admin RPCs
create or replace function public.admin_save_scoring_draft(p_persona text, p_config jsonb, p_notes text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare err text; ver int; new_id uuid;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  err := public.validate_scoring_config(p_config);
  if err is not null then raise exception 'invalid config: %', err; end if;
  select coalesce(max(version), 0) + 1 into ver from public.scoring_profiles where persona = p_persona;
  insert into public.scoring_profiles (persona, version, status, config, notes, created_by)
    values (p_persona, ver, 'draft', p_config, p_notes, 'admin:' || (select auth.uid())::text) returning id into new_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, 'save_draft', jsonb_build_object('id', new_id, 'persona', p_persona, 'version', ver));
  return new_id;
end $$;

create or replace function public.admin_backtest(p_config jsonb, p_persona text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if public.validate_scoring_config(p_config) is not null then raise exception 'invalid config: %', public.validate_scoring_config(p_config); end if;
  return public.scoring_backtest(p_config, p_persona);
end $$;

create or replace function public.admin_set_shadow(p_id uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare sp public.scoring_profiles%rowtype;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into sp from public.scoring_profiles where id = p_id and status = 'draft';
  if not found then raise exception 'draft not found'; end if;
  update public.scoring_profiles set status = 'draft' where persona = sp.persona and status = 'shadow';
  update public.scoring_profiles set status = 'shadow' where id = p_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, 'set_shadow', jsonb_build_object('id', p_id, 'persona', sp.persona));
end $$;

create or replace function public.admin_publish_scoring_profile(p_id uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare sp public.scoring_profiles%rowtype; err text; r record;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into sp from public.scoring_profiles where id = p_id and status in ('draft','shadow','archived');
  if not found then raise exception 'profile not found or already active'; end if;
  err := public.validate_scoring_config(sp.config);
  if err is not null then raise exception 'invalid config: %', err; end if;
  update public.scoring_profiles set status = 'archived' where persona = sp.persona and status = 'active';
  update public.scoring_profiles set status = 'active' where id = p_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, 'publish', jsonb_build_object('id', p_id, 'persona', sp.persona, 'version', sp.version));
  for r in select id from public.profiles loop perform public.refresh_trust_score(r.id); end loop;
end $$;

create or replace function public.admin_rollback_scoring(p_persona text) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare prev public.scoring_profiles%rowtype; r record;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into prev from public.scoring_profiles where persona = p_persona and status = 'archived' order by version desc limit 1;
  if not found then raise exception 'nothing to roll back to'; end if;
  update public.scoring_profiles set status = 'archived' where persona = p_persona and status = 'active';
  update public.scoring_profiles set status = 'active' where id = prev.id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, 'rollback', jsonb_build_object('persona', p_persona, 'to_version', prev.version));
  for r in select id from public.profiles loop perform public.refresh_trust_score(r.id); end loop;
end $$;

create or replace function public.admin_decide_proposal(p_id uuid, p_approve boolean) returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare pr public.scoring_proposals%rowtype; ver int; draft uuid;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into pr from public.scoring_proposals where id = p_id and status = 'pending';
  if not found then raise exception 'proposal not found or already decided'; end if;
  if p_approve then
    select coalesce(max(version), 0) + 1 into ver from public.scoring_profiles where persona = pr.persona;
    insert into public.scoring_profiles (persona, version, status, config, notes, created_by)
      values (pr.persona, ver, 'draft', pr.proposed_config, 'From agent proposal: ' || left(pr.rationale, 400), 'agent-approved-by:' || (select auth.uid())::text)
      returning id into draft;
  end if;
  update public.scoring_proposals set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = (select auth.uid()), decided_at = now(), draft_id = draft where id = p_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, case when p_approve then 'approve_proposal' else 'reject_proposal' end,
            jsonb_build_object('proposal', p_id, 'draft', draft));
  return draft;
end $$;

-- ------------------------------------------------------------ agent RPCs
create or replace function public.agent_get_aggregates() returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog','public' as $$
declare res jsonb;
begin
  select jsonb_build_object(
    'distribution', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select persona, count(*) users, round(avg(trust_score)) avg, percentile_cont(0.5) within group (order by trust_score) p50,
             percentile_cont(0.9) within group (order by trust_score) p90
      from public.profiles group by persona) x),
    'blocks', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select coalesce(persona, 'general') persona, e.key block,
             round(avg((e.value->>'score')::numeric), 1) avg_score, round(avg((e.value->>'max')::numeric), 1) max,
             round(avg(((e.value->>'score')::numeric >= 0.95 * (e.value->>'max')::numeric)::int), 2) share_saturated,
             round(avg(((e.value->>'score')::numeric = 0)::int), 2) share_zero
      from public.trust_score_breakdowns b, jsonb_each(b.blocks) e group by 1, 2) x),
    'verified_share', (select round(avg((verification_level = 'verified')::int), 2) from public.profiles),
    'outcomes', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select ja.status, count(*) applications, round(avg(p.trust_score)) avg_score
      from public.job_applications ja join public.profiles p on p.id = ja.candidate_id group by ja.status) x),
    'shadow_vs_active', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select persona, count(*) users, round(avg(shadow_total - total), 1) avg_shadow_delta
      from public.trust_score_breakdowns where shadow_total is not null group by persona) x)
  ) into res;
  return res;
end $$;

create or replace function public.agent_get_active_config(p_persona text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select config from public.scoring_profiles where status = 'active' and persona in (p_persona, 'general')
  order by (persona = p_persona) desc limit 1
$$;

create or replace function public.agent_create_proposal(p_persona text, p_config jsonb, p_rationale text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare base jsonb; err text; new_id uuid;
begin
  if (select count(*) from public.scoring_proposals where persona = p_persona and status = 'pending') >= 3 then
    raise exception 'too many pending proposals for %', p_persona;
  end if;
  err := public.validate_scoring_config(p_config);
  if err is not null then raise exception 'invalid config: %', err; end if;
  base := public.agent_get_active_config(p_persona);
  err := public.check_proposal_bounds(base, p_config);
  if err is not null then raise exception 'proposal out of bounds: %', err; end if;
  insert into public.scoring_proposals (persona, proposed_config, rationale, backtest, created_by)
    values (p_persona, p_config, left(p_rationale, 4000), public.scoring_backtest(p_config, p_persona), 'agent')
    returning id into new_id;
  insert into public.scoring_audit_log (actor, action, details) values ('agent', 'create_proposal', jsonb_build_object('id', new_id, 'persona', p_persona));
  return new_id;
end $$;

create or replace function public.agent_save_report(p_summary jsonb, p_body text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare new_id uuid;
begin
  insert into public.scoring_reports (summary, body) values (coalesce(p_summary, '{}'::jsonb), left(p_body, 20000)) returning id into new_id;
  insert into public.scoring_audit_log (actor, action, details) values ('agent', 'save_report', jsonb_build_object('id', new_id));
  return new_id;
end $$;

-- Internal functions are not callable by app users; the agent uses the service role.
revoke all on function public.score_signal(uuid, text), public.evaluate_scoring_config(uuid, jsonb),
  public.scoring_backtest(jsonb, text), public.refresh_trust_score(uuid), public.agent_get_aggregates(),
  public.agent_get_active_config(text), public.agent_create_proposal(text, jsonb, text),
  public.agent_save_report(jsonb, text) from public, anon, authenticated;
grant execute on function public.score_signal(uuid, text), public.evaluate_scoring_config(uuid, jsonb),
  public.scoring_backtest(jsonb, text), public.refresh_trust_score(uuid), public.agent_get_aggregates(),
  public.agent_get_active_config(text), public.agent_create_proposal(text, jsonb, text),
  public.agent_save_report(jsonb, text) to service_role;
revoke all on function public.admin_save_scoring_draft(text, jsonb, text), public.admin_backtest(jsonb, text),
  public.admin_set_shadow(uuid), public.admin_publish_scoring_profile(uuid), public.admin_rollback_scoring(text),
  public.admin_decide_proposal(uuid, boolean) from public, anon;
grant execute on function public.admin_save_scoring_draft(text, jsonb, text), public.admin_backtest(jsonb, text),
  public.admin_set_shadow(uuid), public.admin_publish_scoring_profile(uuid), public.admin_rollback_scoring(text),
  public.admin_decide_proposal(uuid, boolean), public.is_scoring_admin() to authenticated;

-- --------------------------------------------------------------- triggers
create or replace function public.trg_refresh_score_col() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  perform public.refresh_trust_score((to_jsonb(coalesce(new, old))->>tg_argv[0])::uuid);
  return null;
end $$;
drop trigger if exists refresh_score_endorsements on public.endorsements;
create trigger refresh_score_endorsements after insert or delete on public.endorsements
  for each row execute function public.trg_refresh_score_col('endorsee_id');
drop trigger if exists refresh_score_links on public.profile_links;
create trigger refresh_score_links after insert or update or delete on public.profile_links
  for each row execute function public.trg_refresh_score_col('user_id');
drop trigger if exists refresh_score_verifications on public.professional_verifications;
create trigger refresh_score_verifications after insert or update or delete on public.professional_verifications
  for each row execute function public.trg_refresh_score_col('candidate_id');
drop trigger if exists refresh_score_profile on public.profiles;
create trigger refresh_score_profile
  after update of headline, bio, avatar_url, location, industry, tags, languages, banner_url,
                  github_username, years_experience, verification_level, persona on public.profiles
  for each row execute function public.trg_refresh_score_id();

-- ------------------------------------------------------------ seed configs
insert into public.scoring_profiles (persona, version, status, notes, created_by, config) values
('general', 1, 'active', 'Trust Score v2 expressed as configuration', 'system', $j$
{"cap_unverified":399,"badges":{"authority":800,"highly_trusted":600,"trusted":400,"contributor":200},"blocks":{
"identity":{"label":"Identity","max":300,"signals":[
 {"k":"email_verified","w":40,"c":"binary","tip":"Confirm your email (+40)"},
 {"k":"linkedin_linked","w":60,"c":"binary","tip":"Connect LinkedIn (+60)"},
 {"k":"github_linked","w":30,"c":"binary","tip":"Connect GitHub (+30)"},
 {"k":"kyc_verified","w":170,"c":"binary","tip":"Verify your identity (+170, lifts the Contributor cap)"}]},
"open_source":{"label":"Open source","max":200,"signals":[
 {"k":"github_merged_prs","w":8,"cap":80,"tip":"Get pull requests merged into other open-source projects (up to +80)"},
 {"k":"github_recent_contributions","w":0.2,"cap":60,"tip":"Contribute regularly: recent activity counts (up to +60)"},
 {"k":"github_stars","w":10,"c":"log","cap":40},
 {"k":"github_original_repos","w":4,"cap":20}]},
"network":{"label":"Network","max":150,"signals":[
 {"k":"network_weighted","w":40,"c":"log","cap":150,"tip":"Grow your connections, especially with recruiters and peers (up to +150)"}]},
"completeness":{"label":"Profile completeness","max":150,"signals":[
 {"k":"has_avatar","w":20,"c":"binary","tip":"Add a profile photo (+20)"},
 {"k":"has_headline","w":25,"c":"binary","tip":"Write a keyword-rich headline (+25)"},
 {"k":"has_bio","w":25,"c":"binary","tip":"Write an About section of 80+ characters (+25)"},
 {"k":"has_location","w":10,"c":"binary","tip":"Add your location (+10)"},
 {"k":"has_industry","w":10,"c":"binary","tip":"Add your industry (+10)"},
 {"k":"has_3_skills","w":15,"c":"binary","tip":"Add at least 3 skills (+15)"},
 {"k":"has_language","w":5,"c":"binary","tip":"Add languages (+5)"},
 {"k":"has_banner","w":10,"c":"binary","tip":"Add a banner image (+10)"},
 {"k":"has_years_experience","w":10,"c":"binary","tip":"Add your years of experience (+10)"},
 {"k":"has_github_username","w":20,"c":"binary","tip":"Link your GitHub username (+20)"}]},
"outreach":{"label":"Outreach and engagement","max":100,"signals":[
 {"k":"noted_requests","w":8,"cap":40,"tip":"Send connection invitations with a personal note (+8 each, up to +40)"},
 {"k":"acceptance_rate","w":40,"cap":40},
 {"k":"posts_90d","w":5,"cap":20,"tip":"Post regularly (up to +20)"},
 {"k":"spam_flag","w":-30,"c":"binary"}]},
"activity":{"label":"Recent activity","max":100,"base":100,"signals":[
 {"k":"idle_days_over_14","w":-2}]}}}
$j$::jsonb),
('developer', 1, 'shadow', 'Developer profile: open-source heavy', 'system', $j$
{"cap_unverified":399,"badges":{"authority":800,"highly_trusted":600,"trusted":400,"contributor":200},"blocks":{
"identity":{"label":"Identity","max":250,"signals":[
 {"k":"email_verified","w":30,"c":"binary","tip":"Confirm your email (+30)"},
 {"k":"linkedin_linked","w":40,"c":"binary","tip":"Connect LinkedIn (+40)"},
 {"k":"github_linked","w":40,"c":"binary","tip":"Connect GitHub (+40)"},
 {"k":"kyc_verified","w":140,"c":"binary","tip":"Verify your identity (+140, lifts the Contributor cap)"}]},
"open_source":{"label":"Open source","max":300,"signals":[
 {"k":"github_merged_prs","w":10,"cap":120,"tip":"Get pull requests merged into other projects (up to +120)"},
 {"k":"github_recent_contributions","w":0.2,"cap":80,"tip":"Contribute regularly (up to +80)"},
 {"k":"github_stars","w":12,"c":"log","cap":60},
 {"k":"github_original_repos","w":4,"cap":20}]},
"network":{"label":"Network","max":80,"signals":[{"k":"network_weighted","w":25,"c":"log","cap":80,"tip":"Grow your network (up to +80)"}]},
"credentials":{"label":"Credentials","max":120,"signals":[
 {"k":"endorsements_received","w":15,"cap":45,"tip":"Ask connections to endorse your skills (+15 each)"},
 {"k":"recommendations_received","w":15,"cap":30,"tip":"Ask for a written recommendation (+15 each)"},
 {"k":"links_certification","w":15,"cap":45,"tip":"Add certifications (+15 each)"}]},
"completeness":{"label":"Profile completeness","max":120,"signals":[
 {"k":"has_avatar","w":15,"c":"binary"},{"k":"has_headline","w":20,"c":"binary","tip":"Write a clear headline (+20)"},
 {"k":"has_bio","w":20,"c":"binary"},{"k":"has_location","w":5,"c":"binary"},{"k":"has_industry","w":5,"c":"binary"},
 {"k":"has_3_skills","w":15,"c":"binary","tip":"Add at least 3 skills (+15)"},{"k":"has_language","w":5,"c":"binary"},
 {"k":"has_banner","w":5,"c":"binary"},{"k":"has_years_experience","w":10,"c":"binary"},
 {"k":"has_github_username","w":10,"c":"binary"},{"k":"links_portfolio","w":10,"cap":10,"tip":"Add a portfolio link (+10)"}]},
"outreach":{"label":"Outreach and engagement","max":60,"signals":[
 {"k":"noted_requests","w":8,"cap":30},{"k":"acceptance_rate","w":20,"cap":20},{"k":"posts_90d","w":5,"cap":10},
 {"k":"spam_flag","w":-20,"c":"binary"}]},
"activity":{"label":"Recent activity","max":70,"base":70,"signals":[{"k":"idle_days_over_14","w":-2}]}}}
$j$::jsonb),
('business_development', 1, 'shadow', 'Business development: network, outreach and employer proof', 'system', $j$
{"cap_unverified":399,"badges":{"authority":800,"highly_trusted":600,"trusted":400,"contributor":200},"blocks":{
"identity":{"label":"Identity","max":250,"signals":[
 {"k":"email_verified","w":30,"c":"binary"},{"k":"linkedin_linked","w":60,"c":"binary","tip":"Connect LinkedIn (+60)"},
 {"k":"kyc_verified","w":160,"c":"binary","tip":"Verify your identity (+160, lifts the Contributor cap)"}]},
"network":{"label":"Network","max":250,"signals":[
 {"k":"network_weighted","w":55,"c":"log","cap":250,"tip":"Grow your network, it matters most for your role (up to +250)"}]},
"outreach":{"label":"Outreach and engagement","max":200,"signals":[
 {"k":"noted_requests","w":10,"cap":80,"tip":"Send invitations with a personal note (+10 each)"},
 {"k":"acceptance_rate","w":60,"cap":60},{"k":"posts_90d","w":5,"cap":20},
 {"k":"post_engagement_90d","w":1,"cap":40,"tip":"Publish posts that people react to (+1 per reaction)"},
 {"k":"spam_flag","w":-40,"c":"binary"}]},
"credentials":{"label":"Credentials","max":150,"signals":[
 {"k":"employer_confirmations","w":40,"cap":80,"tip":"Have an employer confirm your experience (+40 each)"},
 {"k":"endorsements_received","w":15,"cap":40,"tip":"Ask clients and colleagues to endorse you (+15 each)"},
 {"k":"recommendations_received","w":15,"cap":30,"tip":"Ask for a written recommendation (+15 each)"}]},
"completeness":{"label":"Profile completeness","max":100,"signals":[
 {"k":"has_avatar","w":15,"c":"binary","tip":"Add a profile photo (+15)"},{"k":"has_headline","w":25,"c":"binary","tip":"Write a headline recruiters can search (+25)"},
 {"k":"has_bio","w":20,"c":"binary"},{"k":"has_location","w":10,"c":"binary"},{"k":"has_industry","w":15,"c":"binary","tip":"Add your industry (+15)"},
 {"k":"has_years_experience","w":10,"c":"binary"},{"k":"has_3_skills","w":5,"c":"binary"}]},
"activity":{"label":"Recent activity","max":50,"base":50,"signals":[{"k":"idle_days_over_14","w":-1}]}}}
$j$::jsonb),
('marketer', 1, 'shadow', 'Marketer: content reach and portfolio', 'system', $j$
{"cap_unverified":399,"badges":{"authority":800,"highly_trusted":600,"trusted":400,"contributor":200},"blocks":{
"identity":{"label":"Identity","max":250,"signals":[
 {"k":"email_verified","w":30,"c":"binary"},{"k":"linkedin_linked","w":60,"c":"binary","tip":"Connect LinkedIn (+60)"},
 {"k":"kyc_verified","w":160,"c":"binary","tip":"Verify your identity (+160, lifts the Contributor cap)"}]},
"content":{"label":"Content and reach","max":250,"signals":[
 {"k":"posts_90d","w":8,"cap":80,"tip":"Publish regularly (+8 per post, up to +80)"},
 {"k":"post_engagement_90d","w":2,"cap":120,"tip":"Create posts people react to (+2 per reaction)"},
 {"k":"links_case_study","w":15,"cap":50,"tip":"Add case studies (+15 each)"}]},
"network":{"label":"Network","max":150,"signals":[{"k":"network_weighted","w":35,"c":"log","cap":150}]},
"credentials":{"label":"Credentials","max":150,"signals":[
 {"k":"links_portfolio","w":25,"cap":75,"tip":"Add portfolio links (+25 each)"},
 {"k":"endorsements_received","w":15,"cap":45},{"k":"recommendations_received","w":15,"cap":30}]},
"completeness":{"label":"Profile completeness","max":100,"signals":[
 {"k":"has_avatar","w":15,"c":"binary"},{"k":"has_headline","w":20,"c":"binary"},{"k":"has_bio","w":20,"c":"binary"},
 {"k":"has_location","w":5,"c":"binary"},{"k":"has_industry","w":10,"c":"binary"},{"k":"has_3_skills","w":10,"c":"binary"},
 {"k":"has_years_experience","w":10,"c":"binary"},{"k":"has_banner","w":10,"c":"binary"}]},
"outreach":{"label":"Outreach","max":50,"signals":[
 {"k":"noted_requests","w":8,"cap":30},{"k":"acceptance_rate","w":20,"cap":20},{"k":"spam_flag","w":-20,"c":"binary"}]},
"activity":{"label":"Recent activity","max":50,"base":50,"signals":[{"k":"idle_days_over_14","w":-1}]}}}
$j$::jsonb),
('operations', 1, 'shadow', 'Admin and operations: identity, credentials and experience', 'system', $j$
{"cap_unverified":399,"badges":{"authority":800,"highly_trusted":600,"trusted":400,"contributor":200},"blocks":{
"identity":{"label":"Identity","max":300,"signals":[
 {"k":"email_verified","w":40,"c":"binary"},{"k":"linkedin_linked","w":50,"c":"binary","tip":"Connect LinkedIn (+50)"},
 {"k":"kyc_verified","w":170,"c":"binary","tip":"Verify your identity (+170, lifts the Contributor cap)"},
 {"k":"employer_confirmations","w":40,"cap":40,"tip":"Have an employer confirm your experience (+40)"}]},
"credentials":{"label":"Credentials","max":300,"signals":[
 {"k":"links_certification","w":30,"cap":120,"tip":"Add certifications (+30 each)"},
 {"k":"endorsements_received","w":20,"cap":100,"tip":"Ask colleagues to endorse you (+20 each)"},
 {"k":"recommendations_received","w":20,"cap":80,"tip":"Ask for a written recommendation (+20 each)"}]},
"network":{"label":"Network","max":120,"signals":[{"k":"network_weighted","w":30,"c":"log","cap":120}]},
"completeness":{"label":"Profile completeness","max":130,"signals":[
 {"k":"has_avatar","w":15,"c":"binary"},{"k":"has_headline","w":20,"c":"binary"},{"k":"has_bio","w":20,"c":"binary"},
 {"k":"has_location","w":10,"c":"binary"},{"k":"has_industry","w":10,"c":"binary"},{"k":"has_3_skills","w":10,"c":"binary"},
 {"k":"has_years_experience","w":10,"c":"binary"},{"k":"experiences_count","w":10,"cap":30,"tip":"Add your work experience (+10 each)"},
 {"k":"education_count","w":10,"cap":10}]},
"outreach":{"label":"Outreach","max":50,"signals":[
 {"k":"noted_requests","w":8,"cap":30},{"k":"acceptance_rate","w":20,"cap":20},{"k":"spam_flag","w":-20,"c":"binary"}]},
"activity":{"label":"Recent activity","max":100,"base":100,"signals":[{"k":"idle_days_over_14","w":-2}]}}}
$j$::jsonb)
on conflict (persona, version) do nothing;

do $$ declare r record; begin
  for r in select id from public.profiles loop perform public.refresh_trust_score(r.id); end loop;
end $$;
