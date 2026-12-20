-- Traditional search: language/skill filters also accept partner-assessed credentials,
-- optional p_assessed_only, and an `assessed` column ("French — Icosium") for the result badge.
drop function if exists public.search_candidates_advanced(text, text[], text, text, text, text, text, text[], integer, integer, integer, boolean, text);
create or replace function public.search_candidates_advanced(
  p_query text, p_skills text[], p_job_title text, p_company text, p_school text, p_location text, p_industry text,
  p_languages text[], p_min_experience integer, p_max_experience integer, p_graduation_year integer, p_is_veteran boolean, p_open_to_work text,
  p_assessed_only boolean default false)
 returns table(id uuid, full_name text, username text, avatar_url text, bio text, trust_score integer, reputation_points integer, verification_level text, headline text, skills jsonb, experiences jsonb, education jsonb, assessed text[])
 language plpgsql set search_path to 'pg_catalog', 'public'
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
    and (coalesce(p_query,'') = '' or p.full_name ilike '%'||p_query||'%' or p.headline ilike '%'||p_query||'%'
         or p.bio ilike '%'||p_query||'%'
         or exists (select 1 from skills s where s.user_id = p.id and s.name ilike '%'||p_query||'%'))
    and (p_skills is null or array_length(p_skills,1) is null
         or not exists (select 1 from unnest(p_skills) x
              where not ((not coalesce(p_assessed_only,false) and exists (select 1 from skills s where s.user_id = p.id and s.name = x))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('skill','assessment') and lower(a.title) like '%'||lower(x)||'%'))))
    and (coalesce(p_job_title,'') = '' or p.headline ilike '%'||p_job_title||'%')
    and (coalesce(p_company,'') = '' or exists (select 1 from experiences e where e.user_id = p.id and e.company ilike '%'||p_company||'%'))
    and (coalesce(p_school,'') = '' or exists (select 1 from education ed where ed.user_id = p.id and ed.school ilike '%'||p_school||'%'))
    and (coalesce(p_location,'') = '' or p.location ilike '%'||p_location||'%')
    and (coalesce(p_industry,'') = '' or p.industry ilike '%'||p_industry||'%')
    and (p_languages is null or array_length(p_languages,1) is null
         or not exists (select 1 from unnest(p_languages) x
              where not ((not coalesce(p_assessed_only,false) and coalesce(p.languages @> array[x], false))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','assessment') and lower(a.title) like '%'||lower(x)||'%'))))
    and (not coalesce(p_assessed_only,false)
         or (coalesce(array_length(p_skills,1),0) + coalesce(array_length(p_languages,1),0) > 0)
         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','skill','assessment')))
    and (p_graduation_year is null or exists (select 1 from education ed where ed.user_id = p.id and extract(year from ed.end_date) = p_graduation_year))
    and (p_is_veteran is null or p.is_veteran = p_is_veteran)
    and (p_open_to_work is null or p.open_to_work = p_open_to_work);
end; $function$;
grant execute on function public.search_candidates_advanced(text, text[], text, text, text, text, text, text[], integer, integer, integer, boolean, text, boolean) to authenticated;
