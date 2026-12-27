-- Candidate search: apply the experience filter, treat % and _ as plain text, ignore letter case
-- in skills and languages, and return a stable order so pages do not repeat or skip people.
create or replace function public.like_pattern(p text) returns text
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select '%' || replace(replace(replace(coalesce(p, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

create or replace function public.search_candidates_advanced(
  p_query text, p_skills text[], p_job_title text, p_company text, p_school text, p_location text, p_industry text,
  p_languages text[], p_min_experience integer, p_max_experience integer, p_graduation_year integer, p_is_veteran boolean, p_open_to_work text,
  p_assessed_only boolean default false)
 returns table(id uuid, full_name text, username text, avatar_url text, bio text, trust_score integer, reputation_points integer, verification_level text, headline text, skills jsonb, experiences jsonb, education jsonb, assessed text[])
 language plpgsql stable set search_path to 'pg_catalog', 'public'
as $function$
begin
  return query
  select p.id, p.full_name, p.username, p.avatar_url, p.bio, p.trust_score, p.reputation_points,
    p.verification_level, p.headline,
    (select jsonb_agg(s.name) from skills s where s.user_id = p.id),
    (select jsonb_agg(e.*) from experiences e where e.user_id = p.id),
    (select jsonb_agg(ed.*) from education ed where ed.user_id = p.id),
    array(select a.title || ' — ' || a.org from public.candidate_assessed(p.id) a where a.kind in ('language','skill','assessment'))
  from profiles p
  where coalesce(p.role,'') <> 'admin'
    and (coalesce(p_query,'') = '' or p.full_name ilike public.like_pattern(p_query) or p.headline ilike public.like_pattern(p_query)
         or p.bio ilike public.like_pattern(p_query)
         or exists (select 1 from skills s where s.user_id = p.id and s.name ilike public.like_pattern(p_query)))
    and (p_skills is null or array_length(p_skills,1) is null
         or not exists (select 1 from unnest(p_skills) x
              where not ((not coalesce(p_assessed_only,false) and exists (select 1 from skills s where s.user_id = p.id and lower(s.name) = lower(x)))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('skill','assessment') and a.title ilike public.like_pattern(x)))))
    and (coalesce(p_job_title,'') = '' or p.headline ilike public.like_pattern(p_job_title))
    and (coalesce(p_company,'') = '' or exists (select 1 from experiences e where e.user_id = p.id and e.company ilike public.like_pattern(p_company)))
    and (coalesce(p_school,'') = '' or exists (select 1 from education ed where ed.user_id = p.id and ed.school ilike public.like_pattern(p_school)))
    and (coalesce(p_location,'') = '' or p.location ilike public.like_pattern(p_location))
    and (coalesce(p_industry,'') = '' or p.industry ilike public.like_pattern(p_industry))
    and (p_languages is null or array_length(p_languages,1) is null
         or not exists (select 1 from unnest(p_languages) x
              where not ((not coalesce(p_assessed_only,false) and exists (select 1 from unnest(p.languages) l where lower(l) = lower(x)))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','assessment') and a.title ilike public.like_pattern(x)))))
    and (not coalesce(p_assessed_only,false)
         or (coalesce(array_length(p_skills,1),0) + coalesce(array_length(p_languages,1),0) > 0)
         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','skill','assessment')))
    -- People who have not filled in their years of experience do not match an experience filter.
    and (p_min_experience is null or p.years_experience >= p_min_experience)
    and (p_max_experience is null or p.years_experience <= p_max_experience)
    and (p_graduation_year is null or exists (select 1 from education ed where ed.user_id = p.id and extract(year from ed.end_date) = p_graduation_year))
    and (p_is_veteran is null or p.is_veteran = p_is_veteran)
    and (p_open_to_work is null or p.open_to_work = p_open_to_work)
  order by p.trust_score desc nulls last, p.id;
end; $function$;

-- Scoring agent: it may only adjust weights and block maximums by up to 20%.
create or replace function public.check_proposal_bounds(base jsonb, prop jsonb) returns text
language plpgsql immutable set search_path to 'pg_catalog', 'public' as $$
declare r record; s2 jsonb; pw numeric; pm numeric;
begin
  if coalesce(base->>'cap_unverified', '399') <> coalesce(prop->>'cap_unverified', '399') then return 'cap_unverified is immutable for the agent'; end if;
  if coalesce(base->'badges', '{}'::jsonb) <> coalesce(prop->'badges', '{}'::jsonb) then return 'badge thresholds are immutable for the agent'; end if;
  if (select count(*) from jsonb_object_keys(prop->'blocks')) <> (select count(*) from jsonb_object_keys(base->'blocks')) then
    return 'the agent cannot add or remove blocks';
  end if;
  for r in select key bk, value b from jsonb_each(base->'blocks') loop
    pm := (prop->'blocks'->r.bk->>'max')::numeric;
    if pm is null or abs(pm - (r.b->>'max')::numeric) > greatest((r.b->>'max')::numeric * 0.2, 1) then return format('block %s max changes by more than 20%%', r.bk); end if;
    if coalesce((prop->'blocks'->r.bk->>'base')::numeric, 0) <> coalesce((r.b->>'base')::numeric, 0) then return format('the starting points of block %s are immutable for the agent', r.bk); end if;
    if jsonb_array_length(prop->'blocks'->r.bk->'signals') <> jsonb_array_length(r.b->'signals') then
      return format('the agent cannot add or remove signals in block %s', r.bk);
    end if;
  end loop;
  for r in select b.key bk, s->>'k' k, (s->>'w')::numeric w, s from jsonb_each(base->'blocks') b, jsonb_array_elements(b.value->'signals') s loop
    select e into s2 from jsonb_array_elements(prop->'blocks'->r.bk->'signals') e where e->>'k' = r.k limit 1;
    if s2 is null then return format('signal %s/%s cannot be removed by the agent', r.bk, r.k); end if;
    pw := (s2->>'w')::numeric;
    if pw is null or abs(pw - r.w) > greatest(abs(r.w) * 0.2, 1) then return format('weight of %s/%s changes by more than 20%%', r.bk, r.k); end if;
    if sign(pw) <> sign(r.w) then return format('weight of %s/%s cannot change direction', r.bk, r.k); end if;
    if r.k = 'kyc_verified' and pw < r.w then return 'the identity verification weight cannot decrease'; end if;
    if nullif(s2->>'cap', '')::numeric is distinct from nullif(r.s->>'cap', '')::numeric then return format('the limit of %s/%s is immutable for the agent', r.bk, r.k); end if;
    if coalesce(s2->>'c', 'linear') <> coalesce(r.s->>'c', 'linear') then return format('the curve of %s/%s is immutable for the agent', r.bk, r.k); end if;
  end loop;
  return null;
end $$;

-- Recalculates the scores that are oldest or were made with another configuration, a batch at a time.
-- Without it, points for recent activity are only updated when someone edits their profile.
-- Answers {"done": number, "failed": [ids]}. The caller passes failed ids back so that one bad profile does not block the rest.
create or replace function public.refresh_stale_trust_scores(p_limit integer default 200, p_max_age interval default '20 hours', p_skip uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public' as $$
declare r record; done integer := 0; failed uuid[] := '{}';
begin
  for r in
    select p.id from public.profiles p
    left join public.trust_score_breakdowns b on b.user_id = p.id
    left join lateral (
      select sp.id from public.scoring_profiles sp
      where sp.status = 'active' and sp.persona in (coalesce(p.persona, 'general'), 'general')
      order by (sp.persona = coalesce(p.persona, 'general')) desc limit 1
    ) active on true
    where active.id is not null and p.id <> all(coalesce(p_skip, '{}'))
      and (b.user_id is null or b.computed_at < now() - p_max_age or b.config_id is distinct from active.id)
    order by b.computed_at nulls first
    limit least(greatest(coalesce(p_limit, 200), 1), 1000)
  loop
    begin
      perform public.refresh_trust_score(r.id);
      done := done + 1;
    exception when others then
      failed := failed || r.id;
      raise warning 'score refresh failed for %: %', r.id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('done', done, 'failed', to_jsonb(failed));
end $$;
revoke all on function public.refresh_stale_trust_scores(integer, interval, uuid[]) from public, anon, authenticated;
grant execute on function public.refresh_stale_trust_scores(integer, interval, uuid[]) to service_role;

-- Publishing used to recalculate every member in one transaction, which would time out as membership grows.
-- Now the first batch is done at once and /api/cron/refresh-scores finishes the rest.
create or replace function public.admin_publish_scoring_profile(p_id uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare sp public.scoring_profiles%rowtype; err text;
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
  perform public.refresh_stale_trust_scores(200);
end $$;

-- Rolling back now always goes to an older version; doing it twice used to bring the newer one back.
create or replace function public.admin_rollback_scoring(p_persona text) returns void
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare prev public.scoring_profiles%rowtype; current_version integer;
begin
  if not public.is_scoring_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select version into current_version from public.scoring_profiles where persona = p_persona and status = 'active';
  select * into prev from public.scoring_profiles
    where persona = p_persona and status = 'archived' and (current_version is null or version < current_version)
    order by version desc limit 1;
  if not found then raise exception 'nothing to roll back to'; end if;
  update public.scoring_profiles set status = 'archived' where persona = p_persona and status = 'active';
  update public.scoring_profiles set status = 'active' where id = prev.id;
  insert into public.scoring_audit_log (actor, action, details)
    values ('admin:' || (select auth.uid())::text, 'rollback', jsonb_build_object('persona', p_persona, 'to_version', prev.version));
  perform public.refresh_stale_trust_scores(200);
end $$;
