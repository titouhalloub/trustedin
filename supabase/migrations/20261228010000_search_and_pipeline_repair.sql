-- Phase 1 of the employment platform: repairs to search, learning and the hiring pipeline.
--  1. Skills match as whole words: "Java" no longer finds "JavaScript".
--  2. Text is compared without accents or Arabic vowel marks, in Arabic, French and English.
--  3. The Trust Score no longer changes the order of search results.
--  4. Weight suggestions need at least 10 "fit" and 10 "no fit" answers (it was 3).
--  5. Applications and the team board share one list of stages and stay in step.

-- Lower case, no accents, no Arabic vowel marks, one form of alef, yeh and teh marbuta.
create or replace function public.norm_text(t text) returns text
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select btrim(regexp_replace(translate(
    regexp_replace(lower(coalesce(t, '')), '[' || chr(1611) || '-' || chr(1618) || chr(1600) || chr(1648) || ']', '', 'g'),
    'àâäáãåçéèêëîïíìôöóòõùûüúÿñ' || chr(1570) || chr(1571) || chr(1573) || chr(1649) || chr(1609) || chr(1577),
    'aaaaaaceeeeiiiiooooouuuuyn' || chr(1575) || chr(1575) || chr(1575) || chr(1575) || chr(1610) || chr(1607)), '\s+', ' ', 'g'))
$$;

-- True when p_term stands on its own inside p_text. "+", "#" and "&" belong to a word, so "c" is not found in "c++".
-- An Arabic term is also found behind the article and the usual one-letter prefixes.
create or replace function public.has_term(p_text text, p_term text) returns boolean
language plpgsql immutable parallel safe set search_path to 'pg_catalog' as $$
declare term text := public.norm_text(p_term); prefix text := ''; ar_al text := chr(1575) || chr(1604);
begin
  if term = '' or coalesce(p_text, '') = '' then return false; end if;
  if ascii(term) between 1536 and 1791 then
    if left(term, 2) = ar_al and length(term) > 4 then term := substr(term, 3); end if;
    prefix := '(?:[' || chr(1608) || chr(1601) || ']?(?:[' || chr(1576) || chr(1603) || ']?' || ar_al || '|' || chr(1604) || chr(1604)
              || '|[' || chr(1576) || chr(1604) || chr(1603) || '])?)';
  end if;
  term := regexp_replace(term, '([].*+?^${}()|\\[])', '\\\1', 'g');
  return public.norm_text(p_text) ~ ('(?:^|[^[:alnum:]+#&])' || prefix || term || '(?:$|[^[:alnum:]+#&])');
end $$;

-- Read-only lookup of a skill's usual name. Search runs with the member's own rights, so members need it.
grant execute on function public.norm_skill(text) to authenticated;

create or replace function public.smart_search_candidates(p_criteria jsonb, p_limit integer default 30, p_min integer default 35)
 returns table(id uuid, full_name text, avatar_url text, bio text, headline text, trust_score integer, reputation_points integer, relevance integer, reasons jsonb)
 language plpgsql stable set search_path to 'pg_catalog', 'public'
as $function$
declare
  sk text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'skills','[]'::jsonb)) x where trim(x) <> ''), '{}');
  kw text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'keywords','[]'::jsonb)) x where trim(x) <> ''), '{}');
  lc text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'locations','[]'::jsonb)) x where trim(x) <> ''), '{}');
  lg text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'languages','[]'::jsonb)) x where trim(x) <> ''), '{}');
  miny int := nullif(p_criteria->>'min_years','')::int;
  maxy int := nullif(p_criteria->>'max_years','')::int;
  otw  text := nullif(lower(coalesce(p_criteria->>'open_to_work','')), '');
  lgw  numeric := least(40, greatest(5, coalesce(nullif(p_criteria->>'language_weight','')::numeric, 5)));
  req_lg boolean := coalesce(nullif(p_criteria->>'require_language','')::boolean, false);
  req_as boolean := coalesce(nullif(p_criteria->>'require_assessed','')::boolean, false);
  w_sk numeric := case when cardinality(sk) > 0 then 45 else 0 end;
  w_kw numeric := case when cardinality(kw) > 0 then 15 else 0 end;
  w_lc numeric := case when cardinality(lc) > 0 then 15 else 0 end;
  w_y  numeric := case when miny is not null or maxy is not null then 15 else 0 end;
  w_o  numeric := case when otw is not null then 5 else 0 end;
  w_lg numeric := case when cardinality(lg) > 0 then lgw else 0 end;
  wtot numeric;
begin
  wtot := w_sk + w_kw + w_lc + w_y + w_o + w_lg;
  if wtot = 0 then return; end if;
  return query
  with base as (
    select p.id pid, p.full_name fname, p.avatar_url av, p.bio pbio, p.headline hl, p.trust_score ts,
      p.reputation_points rp, p.location loc, p.years_experience yrs, p.open_to_work ow, p.languages langs,
      lower(coalesce(p.headline,'') || ' ' || coalesce(p.bio,'')) ptext,
      (select string_agg(lower(s.name), '|') from skills s where s.user_id = p.id) sknames,
      (select string_agg(lower(coalesce(e.title,'') || ' ' || coalesce(e.description,'')), ' ') from experiences e where e.user_id = p.id) exptext
    from profiles p where coalesce(p.role,'') <> 'admin'
  ), m as (
    select b.*,
      array(select x from unnest(sk) x where public.has_term(b.ptext, x)
              or exists (select 1 from skills s where s.user_id = b.pid and (public.has_term(s.name, x) or public.norm_skill(s.name) = public.norm_skill(x)))) msk,
      array(select s.name from skills s where s.user_id = b.pid and exists (select 1 from unnest(sk) x where public.has_term(s.name, x) or public.norm_skill(s.name) = public.norm_skill(x))) mskname,
      array(select x from unnest(kw) x where public.has_term(b.ptext, x) or public.has_term(b.exptext, x) or public.has_term(b.sknames, x)) mkw,
      exists (select 1 from unnest(lc) l where public.has_term(b.loc, l)) mloc,
      array(select x from unnest(lg) x where exists (select 1 from unnest(coalesce(b.langs,'{}'::text[])) l where public.norm_skill(l) = public.norm_skill(x))) mlg,
      array(select x from unnest(lg) x where exists (select 1 from public.candidate_assessed(b.pid) a where a.kind in ('language','assessment') and (public.has_term(a.title, x) or public.norm_skill(a.title) = public.norm_skill(x)))) malg,
      array(select x from unnest(sk) x where exists (select 1 from public.candidate_assessed(b.pid) a where a.kind in ('skill','assessment') and (public.has_term(a.title, x) or public.norm_skill(a.title) = public.norm_skill(x)))) mask,
      array(select a.title || ' — ' || a.org from public.candidate_assessed(b.pid) a
            where a.kind in ('language','skill','assessment') and exists (select 1 from unnest(lg || sk) x where (public.has_term(a.title, x) or public.norm_skill(a.title) = public.norm_skill(x)))) asm
    from base b
  ), s as (
    select m.*,
      case when w_sk > 0 then (select count(*) from unnest(sk) x where x = any(m.msk) or x = any(m.mask))::numeric / cardinality(sk) else 0 end sk_m,
      case when w_kw > 0 then cardinality(m.mkw)::numeric / cardinality(kw) else 0 end kw_m,
      case when m.mloc then 1 else 0 end lc_m,
      case when w_y = 0 then 0 when m.yrs is null then 0.3
           else greatest(0, 1 - (greatest(coalesce(miny,0) - m.yrs, 0) + greatest(m.yrs - coalesce(maxy,1000), 0)) / 4.0) end y_m,
      case when w_o = 0 then 0 when m.ow = otw then 1 when m.ow is not null then 0.4 else 0 end o_m,
      case when w_lg > 0 then coalesce((select sum(case when x = any(m.malg) then 1.0 when x = any(m.mlg) then 0.7 else 0 end) from unnest(lg) x), 0) / cardinality(lg) else 0 end lg_m
    from m
  ), r as (
    select s.*, round(100 * (w_sk*sk_m + w_kw*kw_m + w_lc*lc_m + w_y*y_m + w_o*o_m + w_lg*lg_m) / wtot)::int raw_rel
    from s
  ), f as (
    select r.*, case when (w_sk > 0 and sk_m = 0) or (req_lg and w_lg > 0 and lg_m = 0)
                       or (req_as and (w_lg > 0 or w_sk > 0) and cardinality(r.malg) + cardinality(r.mask) = 0)
                     then least(raw_rel, 20) else raw_rel end rel from r
  )
  select f.pid, f.fname, f.av, f.pbio, f.hl, f.ts, f.rp, f.rel,
    to_jsonb(array_remove(array[
      case when cardinality(f.asm) > 0 then 'Assessed: ' || array_to_string(f.asm[1:3], '; ') end,
      case when cardinality(f.mskname) > 0 then 'Skills: ' || array_to_string(f.mskname[1:5], ', ')
           when cardinality(f.msk) > 0 then 'Mentions: ' || array_to_string(f.msk, ', ') end,
      case when cardinality(f.mkw) > 0 then 'Keywords: ' || array_to_string(f.mkw, ', ') end,
      case when w_lc > 0 and f.mloc then 'Location: ' || f.loc end,
      case when w_y > 0 and f.yrs is not null and f.y_m >= 1 then f.yrs || ' years of experience'
           when w_y > 0 and f.yrs is not null then f.yrs || ' years (wanted ' || coalesce(miny::text,'0') || case when maxy is not null then '-' || maxy else '+' end || ')' end,
      case when w_o > 0 and f.ow = otw then 'Open to ' || f.ow || ' work' end,
      case when cardinality(f.mlg) > 0 or cardinality(f.malg) > 0 then 'Speaks ' || array_to_string(array(select distinct y from unnest(f.mlg || f.malg) y), ', ') end
    ], null))
  from f
  where f.rel >= p_min
  -- The Trust Score is shown next to each person but never moves anyone up or down. Assessed skills do.
  order by f.rel + least(cardinality(f.malg) + cardinality(f.mask), 2) * 4 desc, md5(f.pid::text)
  limit greatest(1, least(p_limit, 100));
end; $function$;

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
              where not ((not coalesce(p_assessed_only,false) and exists (select 1 from skills s where s.user_id = p.id and public.norm_skill(s.name) = public.norm_skill(x)))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('skill','assessment') and (public.has_term(a.title, x) or public.norm_skill(a.title) = public.norm_skill(x))))))
    and (coalesce(p_job_title,'') = '' or p.headline ilike public.like_pattern(p_job_title))
    and (coalesce(p_company,'') = '' or exists (select 1 from experiences e where e.user_id = p.id and e.company ilike public.like_pattern(p_company)))
    and (coalesce(p_school,'') = '' or exists (select 1 from education ed where ed.user_id = p.id and ed.school ilike public.like_pattern(p_school)))
    and (coalesce(p_location,'') = '' or p.location ilike public.like_pattern(p_location))
    and (coalesce(p_industry,'') = '' or p.industry ilike public.like_pattern(p_industry))
    and (p_languages is null or array_length(p_languages,1) is null
         or not exists (select 1 from unnest(p_languages) x
              where not ((not coalesce(p_assessed_only,false) and exists (select 1 from unnest(p.languages) l where public.norm_skill(l) = public.norm_skill(x)))
                         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','assessment') and (public.has_term(a.title, x) or public.norm_skill(a.title) = public.norm_skill(x))))))
    and (not coalesce(p_assessed_only,false)
         or (coalesce(array_length(p_skills,1),0) + coalesce(array_length(p_languages,1),0) > 0)
         or exists (select 1 from public.candidate_assessed(p.id) a where a.kind in ('language','skill','assessment')))
    -- People who have not filled in their years of experience do not match an experience filter.
    and (p_min_experience is null or p.years_experience >= p_min_experience)
    and (p_max_experience is null or p.years_experience <= p_max_experience)
    and (p_graduation_year is null or exists (select 1 from education ed where ed.user_id = p.id and extract(year from ed.end_date) = p_graduation_year))
    and (p_is_veteran is null or p.is_veteran = p_is_veteran)
    and (p_open_to_work is null or p.open_to_work = p_open_to_work)
  -- Newest members first. Sorting by Trust Score is a choice on the page, not the default.
  order by p.created_at desc nulls last, p.id;
end; $function$;

-- ------------------------------------------------------------ weight suggestions
do $p$
declare d text; n text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'recruiter_suggest_weights';
  if d is null then raise notice 'recruiter_suggest_weights is not installed'; return; end if;
  n := replace(replace(d, 'nfit < 3 or nno < 3', 'nfit < 10 or nno < 10'), '''needed'', 3', '''needed'', 10');
  if position('nfit < 10' in n) = 0 then raise exception 'weight suggestion patch did not apply'; end if;
  execute n;
end $p$;

-- ------------------------------------------------------------ one pipeline
-- "shortlist" is for people the team found; the other stages are the ones applications already use.
alter table public.project_pipeline add column if not exists job_id bigint;
alter table public.project_pipeline drop constraint if exists project_pipeline_stage_check;
update public.project_pipeline set stage = 'hired' where stage = 'placed';
alter table public.project_pipeline add constraint project_pipeline_stage_check
  check (stage in ('shortlist','applied','screening','interview','offer','hired','rejected'));

-- The app version before this one still sends "placed".
create or replace function public.pipeline_stage_names() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if new.stage = 'placed' then new.stage := 'hired'; end if;
  return new;
end $$;
drop trigger if exists project_pipeline_stage_names on public.project_pipeline;
create trigger project_pipeline_stage_names before insert or update of stage on public.project_pipeline
  for each row execute function public.pipeline_stage_names();

-- An application to a job of a team project puts the person on the team board and keeps the card's stage the same.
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
   where j.id = new.job_id and rp.org_id is not null;
  if v_project is null then return null; end if;
  insert into public.project_pipeline as c (project_id, organization_id, candidate_id, job_id, stage)
  values (v_project, v_org, new.candidate_id, new.job_id,
          case when new.status in ('applied','screening','interview','offer','hired','rejected') then new.status else 'applied' end)
  on conflict (project_id, candidate_id) where candidate_id is not null
  do update set stage = excluded.stage, job_id = excluded.job_id, updated_at = now()
  where c.stage is distinct from excluded.stage or c.job_id is distinct from excluded.job_id;
  return null;
end $$;
drop trigger if exists job_applications_to_pipeline on public.job_applications;
create trigger job_applications_to_pipeline after insert or update or delete on public.job_applications
  for each row execute function public.application_to_pipeline();

-- Moving the card moves the application. "shortlist" has no matching application status, so it is left alone.
create or replace function public.pipeline_to_application() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.job_id is not null and new.candidate_id is not null and new.stage <> 'shortlist' then
    update public.job_applications set status = new.stage
     where job_id = new.job_id and candidate_id = new.candidate_id and status is distinct from new.stage;
  end if;
  return null;
end $$;
drop trigger if exists project_pipeline_to_application on public.project_pipeline;
create trigger project_pipeline_to_application after update of stage on public.project_pipeline
  for each row when (old.stage is distinct from new.stage) execute function public.pipeline_to_application();

revoke all on function public.pipeline_stage_names(), public.application_to_pipeline(), public.pipeline_to_application() from public, anon, authenticated;

-- Applications made before this migration.
insert into public.project_pipeline (project_id, organization_id, candidate_id, job_id, stage)
select distinct on (rp.id, a.candidate_id) rp.id, rp.org_id, a.candidate_id, a.job_id,
       case when a.status in ('applied','screening','interview','offer','hired','rejected') then a.status else 'applied' end
  from public.job_applications a join public.jobs j on j.id = a.job_id join public.recruiter_projects rp on rp.id = j.project_id
 where rp.org_id is not null and a.candidate_id is not null
 order by rp.id, a.candidate_id, a.created_at desc
on conflict (project_id, candidate_id) where candidate_id is not null do nothing;
