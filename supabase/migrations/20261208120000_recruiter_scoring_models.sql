-- Recruiter-owned scoring models: one per role (recruiter project), with role-specific signals.
-- The platform Trust Score stays admin-managed; the four persona profiles become starter templates.

alter table public.scoring_profiles
  add column if not exists kind text not null default 'platform' check (kind in ('platform','template','recruiter')),
  add column if not exists owner_id uuid references public.profiles(id) on delete cascade,
  add column if not exists project_id bigint references public.recruiter_projects(id) on delete cascade,
  add column if not exists role_title text;
alter table public.scoring_profiles drop constraint if exists scoring_profiles_persona_check;
alter table public.scoring_profiles alter column persona drop not null;

update public.scoring_profiles set kind = 'template', status = 'draft'
  where persona in ('developer','business_development','marketer','operations') and kind = 'platform';

drop index if exists public.scoring_one_active;
drop index if exists public.scoring_one_shadow;
create unique index scoring_one_active on public.scoring_profiles (persona) where status = 'active' and kind = 'platform';
create unique index scoring_one_shadow on public.scoring_profiles (persona) where status = 'shadow' and kind = 'platform';
create unique index scoring_one_active_per_project on public.scoring_profiles (project_id) where status = 'active' and kind = 'recruiter';
create unique index scoring_project_version on public.scoring_profiles (project_id, version) where kind = 'recruiter';

drop policy if exists "Owners read their models" on public.scoring_profiles;
create policy "Owners read their models" on public.scoring_profiles for select to authenticated
  using (owner_id = (select auth.uid()) or kind = 'template');

create or replace function public.is_recruiter() returns boolean
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('recruiter','admin'))
      or exists (select 1 from public.recruiter_projects where recruiter_id = (select auth.uid()))
$$;

-- Role-specific signals take arguments from the model (required skills, experience range...).
create or replace function public.scoring_signal_keys() returns text[] language sql immutable as $$
  select array['email_verified','linkedin_linked','github_linked','kyc_verified','employer_confirmations',
    'github_merged_prs','github_recent_contributions','github_stars','github_original_repos',
    'network_weighted','accepted_connections','endorsements_received','recommendations_received',
    'noted_requests','acceptance_rate','posts_90d','post_engagement_90d','spam_flag','idle_days_over_14',
    'links_portfolio','links_certification','links_case_study','skills_count','experiences_count','education_count',
    'has_avatar','has_headline','has_bio','has_location','has_industry','has_3_skills','has_language',
    'has_banner','has_years_experience','has_github_username',
    'skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag']
$$;
create or replace function public.scoring_param_keys() returns text[] language sql immutable as $$
  select array['skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag']
$$;

create or replace function public.recruiter_signal(p_user uuid, k text, args jsonb) returns numeric
language plpgsql stable security definer set search_path to 'pg_catalog','public' as $$
declare p public.profiles%rowtype; wanted text[]; total int; hit int; hay text; v numeric := 0;
begin
  select * into p from public.profiles where id = p_user;
  if not found then return 0; end if;
  case k
    when 'skills_match', 'preferred_skills_match' then
      select coalesce(array_agg(lower(btrim(x))), '{}') into wanted from jsonb_array_elements_text(coalesce(args->'skills', '[]'::jsonb)) x;
      total := coalesce(array_length(wanted, 1), 0);
      if total > 0 then
        select count(*) into hit from unnest(wanted) w where
          exists (select 1 from public.skills s where s.user_id = p_user and lower(s.name) = w)
          or w = any (select lower(t) from unnest(coalesce(p.tags, '{}')) t);
        v := hit::numeric / total;
      end if;
    when 'years_in_range' then
      if p.years_experience is not null
         and p.years_experience >= coalesce((args->>'min')::int, 0)
         and p.years_experience <= coalesce((args->>'max')::int, 100) then v := 1; end if;
    when 'location_match' then
      select coalesce(array_agg(lower(btrim(x))), '{}') into wanted from jsonb_array_elements_text(coalesce(args->'locations', '[]'::jsonb)) x;
      if exists (select 1 from unnest(wanted) w where w <> '' and lower(coalesce(p.location, '')) like '%' || w || '%') then v := 1; end if;
    when 'industry_match' then
      select coalesce(array_agg(lower(btrim(x))), '{}') into wanted from jsonb_array_elements_text(coalesce(args->'industries', '[]'::jsonb)) x;
      if exists (select 1 from unnest(wanted) w where w <> '' and lower(coalesce(p.industry, '')) like '%' || w || '%') then v := 1; end if;
    when 'keyword_match' then
      select coalesce(array_agg(lower(btrim(x))), '{}') into wanted from jsonb_array_elements_text(coalesce(args->'keywords', '[]'::jsonb)) x;
      total := coalesce(array_length(wanted, 1), 0);
      if total > 0 then
        select lower(coalesce(p.headline, '') || ' ' || coalesce(p.bio, '') || ' ' ||
                     coalesce((select string_agg(coalesce(e.title, ''), ' ') from public.experiences e where e.user_id = p_user), ''))
          into hay;
        select count(*) into hit from unnest(wanted) w where w <> '' and position(w in hay) > 0;
        v := hit::numeric / total;
      end if;
    when 'open_to_work_flag' then
      if coalesce(p.open_to_work, '') not in ('', 'no', 'none', 'false') then v := 1; end if;
    else v := 0;
  end case;
  return v;
end $$;

create or replace function public.evaluate_scoring_config(p_user uuid, p_cfg jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog','public','auth' as $$
declare
  b record; s jsonb; v numeric; w numeric; cap numeric; pts numeric; bsum numeric; bmax numeric;
  bscore int; tips jsonb; blocks jsonb := '{}'::jsonb; total int := 0; capv int; capped boolean := false;
  verified boolean; badges jsonb := coalesce(p_cfg->'badges', '{}'::jsonb); badge text;
  param_keys text[] := public.scoring_param_keys(); is_rec boolean := coalesce(p_cfg->>'model', '') = 'recruiter';
begin
  for b in select key, value from jsonb_each(p_cfg->'blocks') loop
    bmax := (b.value->>'max')::numeric;
    bsum := coalesce((b.value->>'base')::numeric, 0);
    tips := '[]'::jsonb;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      if (s->>'k') = any (param_keys) then v := public.recruiter_signal(p_user, s->>'k', coalesce(s->'args', '{}'::jsonb));
      else v := public.score_signal(p_user, s->>'k'); end if;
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
  capv := least(case when is_rec then 1000 else 399 end, coalesce((p_cfg->>'cap_unverified')::int, case when is_rec then 1000 else 399 end));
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
        pkeys text[] := public.scoring_param_keys(); a text; is_rec boolean := coalesce(cfg->>'model', '') = 'recruiter';
begin
  if cfg is null or jsonb_typeof(cfg->'blocks') <> 'object' then return 'config.blocks must be an object'; end if;
  if cfg->>'cap_unverified' is not null and (cfg->>'cap_unverified')::int > (case when is_rec then 1000 else 399 end) then
    return 'cap_unverified is too high';
  end if;
  for b in select key, value from jsonb_each(cfg->'blocks') loop
    if (b.value->>'max') is null or (b.value->>'max')::numeric <= 0 then return format('block %s needs a positive max', b.key); end if;
    msum := msum + (b.value->>'max')::numeric;
    if jsonb_typeof(b.value->'signals') <> 'array' then return format('block %s needs a signals array', b.key); end if;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      if not (s->>'k' = any (keys)) then return format('unknown signal %s', s->>'k'); end if;
      if (s->>'k' = any (pkeys)) and not is_rec then return format('signal %s is only for recruiter models', s->>'k'); end if;
      w := (s->>'w')::numeric;
      if w is null or w < -150 or w > 400 then return format('weight of %s out of range', s->>'k'); end if;
      if coalesce(s->>'c', 'linear') not in ('binary','linear','log') then return format('bad curve for %s', s->>'k'); end if;
      if s->'args' is not null then
        if jsonb_typeof(s->'args') <> 'object' then return format('args of %s must be an object', s->>'k'); end if;
        for a in select key from jsonb_each(s->'args') where jsonb_typeof(value) = 'array' and jsonb_array_length(value) > 25 loop
          return format('too many values in %s of %s (max 25)', a, s->>'k');
        end loop;
      end if;
    end loop;
  end loop;
  if msum > 1000 then return 'block maxima must sum to at most 1000'; end if;
  return null;
end $$;

-- ------------------------------------------------------------ recruiter RPCs
create or replace function public.recruiter_save_model(p_project_id bigint, p_role_title text, p_config jsonb, p_notes text,
                                                       p_activate boolean default false, p_source text default 'manual')
returns uuid language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare me uuid := (select auth.uid()); err text; ver int; new_id uuid; cfg jsonb := coalesce(p_config, '{}'::jsonb) || '{"model":"recruiter"}'::jsonb;
begin
  if me is null or not public.is_recruiter() then raise exception 'recruiters only' using errcode = '42501'; end if;
  if not exists (select 1 from public.recruiter_projects where id = p_project_id and recruiter_id = me) then
    raise exception 'not your project' using errcode = '42501';
  end if;
  err := public.validate_scoring_config(cfg);
  if err is not null then raise exception 'invalid model: %', err; end if;
  if (select count(*) from public.scoring_profiles where project_id = p_project_id and kind = 'recruiter') >= 60 then
    raise exception 'too many versions for this role; archive some first';
  end if;
  if p_source = 'assistant' and (select count(*) from public.scoring_profiles
        where owner_id = me and kind = 'recruiter' and created_by like 'assistant:%' and created_at > now() - interval '1 day') >= 10 then
    raise exception 'daily assistant limit reached';
  end if;
  select coalesce(max(version), 0) + 1 into ver from public.scoring_profiles where project_id = p_project_id and kind = 'recruiter';
  if p_activate then
    update public.scoring_profiles set status = 'archived' where project_id = p_project_id and kind = 'recruiter' and status = 'active';
  end if;
  insert into public.scoring_profiles (persona, version, status, config, notes, created_by, kind, owner_id, project_id, role_title)
    values (null, ver, case when p_activate then 'active' else 'draft' end, cfg, left(p_notes, 500),
            case when p_source = 'assistant' then 'assistant:' else 'recruiter:' end || me::text, 'recruiter', me, p_project_id, left(p_role_title, 120))
    returning id into new_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('recruiter:' || me::text, 'save_model', jsonb_build_object('id', new_id, 'project', p_project_id, 'activate', p_activate, 'source', p_source));
  return new_id;
end $$;

create or replace function public.recruiter_activate_model(p_id uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare me uuid := (select auth.uid()); m public.scoring_profiles%rowtype;
begin
  select * into m from public.scoring_profiles where id = p_id and kind = 'recruiter' and owner_id = me;
  if not found then raise exception 'model not found' using errcode = '42501'; end if;
  update public.scoring_profiles set status = 'archived' where project_id = m.project_id and kind = 'recruiter' and status = 'active';
  update public.scoring_profiles set status = 'active' where id = p_id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('recruiter:' || me::text, 'activate_model', jsonb_build_object('id', p_id, 'project', m.project_id));
end $$;

create or replace function public.recruiter_score_candidates(p_model_id uuid, p_candidates uuid[])
returns table (candidate_id uuid, fit integer, blocks jsonb)
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare me uuid := (select auth.uid()); m public.scoring_profiles%rowtype; c uuid; ev jsonb;
begin
  select * into m from public.scoring_profiles where id = p_model_id and kind = 'recruiter' and owner_id = me;
  if not found then raise exception 'model not found' using errcode = '42501'; end if;
  if coalesce(array_length(p_candidates, 1), 0) > 50 then raise exception 'at most 50 candidates per call'; end if;
  foreach c in array coalesce(p_candidates, '{}') loop
    ev := public.evaluate_scoring_config(c, m.config);
    candidate_id := c; fit := (ev->>'total')::int; blocks := ev->'blocks';
    return next;
  end loop;
end $$;

revoke all on function public.recruiter_signal(uuid, text, jsonb), public.scoring_param_keys() from public, anon, authenticated;
grant execute on function public.recruiter_signal(uuid, text, jsonb), public.scoring_param_keys() to service_role;
revoke all on function public.recruiter_save_model(bigint, text, jsonb, text, boolean, text),
  public.recruiter_activate_model(uuid), public.recruiter_score_candidates(uuid, uuid[]) from public, anon;
grant execute on function public.recruiter_save_model(bigint, text, jsonb, text, boolean, text),
  public.recruiter_activate_model(uuid), public.recruiter_score_candidates(uuid, uuid[]), public.is_recruiter() to authenticated;
