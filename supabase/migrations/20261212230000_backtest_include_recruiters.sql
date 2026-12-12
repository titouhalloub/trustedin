-- Independent recruiters can look for jobs too: recruiters are rankable candidates. Only admin (staff) accounts are
-- left out. The recruiter's own profile is included and flagged is_me so a test account is visible in the backtest.
create or replace function public.recruiter_backtest(p_model_id uuid, p_compare_id uuid default null::uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare me uuid := (select auth.uid()); ma public.scoring_profiles%rowtype; mb public.scoring_profiles%rowtype;
  has_b boolean := false; ids uuid[]; rows jsonb; summ jsonb;
begin
  if me is null or not public.is_recruiter() then raise exception 'recruiters only' using errcode = '42501'; end if;
  select * into ma from public.scoring_profiles where id = p_model_id and kind = 'recruiter' and owner_id = me;
  if not found then raise exception 'model not found' using errcode = '42501'; end if;
  if p_compare_id is not null then
    select * into mb from public.scoring_profiles where id = p_compare_id and kind = 'recruiter' and owner_id = me and project_id = ma.project_id;
    if not found then raise exception 'compare model not found' using errcode = '42501'; end if;
    has_b := true;
  else
    select * into mb from public.scoring_profiles where project_id = ma.project_id and kind = 'recruiter' and status = 'active' and id <> ma.id;
    has_b := found;
  end if;
  select array_agg(distinct x.id) into ids from (
    (select candidate_id as id from public.recruiter_candidate_feedback where project_id = ma.project_id and recruiter_id = me limit 30)
    union all
    (select id from public.profiles where coalesce(role, '') <> 'admin'
       order by trust_score desc nulls last limit 30)
    union all
    (select me)
  ) x;
  with s as (
    select p.id, p.full_name, p.avatar_url, f.verdict, (p.id = me) as is_me,
           (public.evaluate_scoring_config(p.id, ma.config)->>'total')::int as score_a,
           case when has_b then (public.evaluate_scoring_config(p.id, mb.config)->>'total')::int end as score_b
      from public.profiles p
      left join public.recruiter_candidate_feedback f on f.candidate_id = p.id and f.project_id = ma.project_id and f.recruiter_id = me
     where p.id = any (coalesce(ids, '{}'))
  ), r as (
    select s.*, rank() over (order by score_a desc) as rank_a,
           case when has_b then rank() over (order by score_b desc) end as rank_b
      from s
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by rank_a), '[]'::jsonb),
         jsonb_build_object(
           'fit_avg_rank_a', round(avg(rank_a) filter (where verdict = 'fit'), 1),
           'no_fit_avg_rank_a', round(avg(rank_a) filter (where verdict = 'no_fit'), 1),
           'fit_avg_rank_b', round(avg(rank_b) filter (where verdict = 'fit'), 1),
           'no_fit_avg_rank_b', round(avg(rank_b) filter (where verdict = 'no_fit'), 1),
           'top10_overlap', count(*) filter (where rank_a <= 10 and rank_b <= 10),
           'moved_5_plus', count(*) filter (where abs(rank_a - rank_b) >= 5))
    into rows, summ from r;
  return jsonb_build_object('model_version', ma.version, 'compare_version', case when has_b then mb.version end,
                            'rows', rows, 'summary', summ);
end $function$;
