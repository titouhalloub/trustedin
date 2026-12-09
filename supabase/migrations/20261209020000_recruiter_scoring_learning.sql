-- Recruiter scoring upgrades: (1) backtest, (2) fit / no-fit feedback with bounded weight suggestions,
-- (3) fuzzier skill matching (aliases + trigram), for the skills signals only.

create extension if not exists pg_trgm with schema extensions;

-- ------------------------------------------------------------ (3) skill aliases
create table if not exists public.skill_aliases (
  alias text primary key check (alias = lower(btrim(alias))),
  canonical text not null check (canonical = lower(btrim(canonical)))
);
alter table public.skill_aliases enable row level security;
drop policy if exists "Anyone signed in reads skill aliases" on public.skill_aliases;
create policy "Anyone signed in reads skill aliases" on public.skill_aliases for select to authenticated using (true);

insert into public.skill_aliases (alias, canonical) values
  ('js','javascript'),('es6','javascript'),('ecmascript','javascript'),('ts','typescript'),
  ('node','node.js'),('nodejs','node.js'),('node js','node.js'),
  ('react','react'),('reactjs','react'),('react.js','react'),('react js','react'),
  ('nextjs','next.js'),('next','next.js'),('vue','vue.js'),('vuejs','vue.js'),
  ('angularjs','angular'),('golang','go'),('go lang','go'),
  ('py','python'),('python3','python'),('k8s','kubernetes'),('kube','kubernetes'),
  ('postgres','postgresql'),('psql','postgresql'),('pg','postgresql'),('mongo','mongodb'),('mysql','mysql'),
  ('ml','machine learning'),('ai','artificial intelligence'),('nlp','natural language processing'),
  ('dl','deep learning'),('llm','large language models'),('llms','large language models'),
  ('aws','amazon web services'),('gcp','google cloud'),('google cloud platform','google cloud'),('azure','microsoft azure'),
  ('ci/cd','ci cd'),('cicd','ci cd'),('devops','devops'),('tf','terraform'),
  ('ui/ux','ux design'),('ux','ux design'),('ui design','ux design'),('user experience','ux design'),
  ('seo','search engine optimization'),('sem','search engine marketing'),
  ('crm','customer relationship management'),('b2b sales','b2b sales'),('biz dev','business development'),
  ('bd','business development'),('pm','product management'),('product manager','product management'),
  ('hr','human resources'),('ops','operations'),('csharp','c#'),('c sharp','c#'),('cpp','c++'),
  ('dotnet','.net'),('dot net','.net'),('rubyonrails','ruby on rails'),('rails','ruby on rails'),
  ('excel','microsoft excel'),('ms excel','microsoft excel'),('powerbi','power bi'),
  ('sql server','microsoft sql server'),('mssql','microsoft sql server'),('rest','rest api'),('restful','rest api'),
  ('docker','docker'),('gh actions','github actions'),('tailwind','tailwind css'),('tailwindcss','tailwind css'),
  ('scrum master','scrum'),('agile methodology','agile')
on conflict (alias) do nothing;

create or replace function public.norm_skill(t text) returns text
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select coalesce((select a.canonical from public.skill_aliases a where a.alias = lower(btrim(t))), lower(btrim(t)))
$$;

-- Skills signals: exact or alias match counts 1, a close trigram match (>= 0.6) counts 0.7.
create or replace function public.recruiter_signal(p_user uuid, k text, args jsonb) returns numeric
language plpgsql stable security definer set search_path to 'pg_catalog','public','extensions' as $$
declare p public.profiles%rowtype; wanted text[]; have text[]; total int; hit int; hay text; v numeric := 0;
begin
  select * into p from public.profiles where id = p_user;
  if not found then return 0; end if;
  case k
    when 'skills_match', 'preferred_skills_match' then
      select coalesce(array_agg(public.norm_skill(x)) filter (where btrim(x) <> ''), '{}') into wanted
        from jsonb_array_elements_text(coalesce(args->'skills', '[]'::jsonb)) x;
      total := coalesce(array_length(wanted, 1), 0);
      if total > 0 then
        select coalesce(array_agg(distinct public.norm_skill(q.n)) filter (where q.n is not null), '{}') into have from (
          select s.name as n from public.skills s where s.user_id = p_user
          union all select t from unnest(coalesce(p.tags, '{}')) t) q;
        select coalesce(sum(case
            when w = any (have) then 1
            when length(w) >= 4 and exists (select 1 from unnest(have) h where length(h) >= 4 and similarity(h, w) >= 0.6) then 0.7
            else 0 end), 0) into v from unnest(wanted) w;
        v := v / total;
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

-- ------------------------------------------------------------ (2) feedback
create table if not exists public.recruiter_candidate_feedback (
  project_id bigint not null references public.recruiter_projects(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  recruiter_id uuid not null references public.profiles(id) on delete cascade,
  verdict text not null check (verdict in ('fit','no_fit')),
  created_at timestamptz not null default now(),
  primary key (project_id, candidate_id)
);
alter table public.recruiter_candidate_feedback enable row level security;
drop policy if exists "Recruiters read own feedback" on public.recruiter_candidate_feedback;
create policy "Recruiters read own feedback" on public.recruiter_candidate_feedback for select to authenticated
  using (recruiter_id = (select auth.uid()));
create index if not exists recruiter_feedback_recruiter_idx on public.recruiter_candidate_feedback (recruiter_id);
create index if not exists recruiter_feedback_candidate_idx on public.recruiter_candidate_feedback (candidate_id);

-- p_verdict null removes the label.
create or replace function public.recruiter_set_feedback(p_project_id bigint, p_candidate uuid, p_verdict text)
returns void language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not public.is_recruiter() then raise exception 'recruiters only' using errcode = '42501'; end if;
  if not exists (select 1 from public.recruiter_projects where id = p_project_id and recruiter_id = me) then
    raise exception 'not your project' using errcode = '42501';
  end if;
  if p_verdict is null then
    delete from public.recruiter_candidate_feedback where project_id = p_project_id and candidate_id = p_candidate and recruiter_id = me;
  elsif p_verdict in ('fit','no_fit') then
    insert into public.recruiter_candidate_feedback (project_id, candidate_id, recruiter_id, verdict)
      values (p_project_id, p_candidate, me, p_verdict)
      on conflict (project_id, candidate_id) do update set verdict = excluded.verdict, created_at = now();
  else raise exception 'bad verdict';
  end if;
end $$;

-- Points one signal gives a candidate (same maths as evaluate_scoring_config).
create or replace function public.recruiter_signal_points(p_user uuid, s jsonb) returns numeric
language plpgsql stable security definer set search_path to 'pg_catalog','public' as $$
declare v numeric; w numeric := (s->>'w')::numeric; cap numeric := nullif(s->>'cap', '')::numeric; pts numeric;
begin
  if (s->>'k') = any (public.scoring_param_keys()) then v := public.recruiter_signal(p_user, s->>'k', coalesce(s->'args', '{}'::jsonb));
  else v := public.score_signal(p_user, s->>'k'); end if;
  pts := case coalesce(s->>'c', 'linear')
           when 'binary' then case when v > 0 then w else 0 end
           when 'log' then w * ln(1 + greatest(v, 0))
           else w * v end;
  if cap is not null and w >= 0 then pts := least(pts, cap); end if;
  return pts;
end $$;

-- Suggests weight changes from the recruiter's own fit / no-fit labels. Changes are bounded to +-20% per signal,
-- only for signals whose average strength differs clearly between the two groups, and never applied automatically.
create or replace function public.recruiter_suggest_weights(p_model_id uuid) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare me uuid := (select auth.uid()); m public.scoring_profiles%rowtype; nfit int; nno int;
  b record; s jsonb; sigs jsonb; newblocks jsonb := '{}'::jsonb; changes jsonb := '[]'::jsonb;
  mf numeric; mn numeric; lift numeric; w numeric; nw numeric;
begin
  select * into m from public.scoring_profiles where id = p_model_id and kind = 'recruiter' and owner_id = me;
  if not found then raise exception 'model not found' using errcode = '42501'; end if;
  select count(*) filter (where verdict = 'fit'), count(*) filter (where verdict = 'no_fit') into nfit, nno
    from public.recruiter_candidate_feedback where project_id = m.project_id and recruiter_id = me;
  if nfit < 3 or nno < 3 then
    return jsonb_build_object('ready', false, 'fit', nfit, 'no_fit', nno, 'needed', 3);
  end if;
  for b in select key, value from jsonb_each(m.config->'blocks') loop
    sigs := '[]'::jsonb;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      w := (s->>'w')::numeric; nw := w;
      if w > 0 then
        select coalesce(avg(least(1, greatest(0, public.recruiter_signal_points(f.candidate_id, s) / w))) filter (where f.verdict = 'fit'), 0),
               coalesce(avg(least(1, greatest(0, public.recruiter_signal_points(f.candidate_id, s) / w))) filter (where f.verdict = 'no_fit'), 0)
          into mf, mn
          from public.recruiter_candidate_feedback f where f.project_id = m.project_id and f.recruiter_id = me;
        lift := mf - mn;
        if abs(lift) >= 0.15 then
          nw := least(400, round(w * (1 + greatest(-0.2, least(0.2, lift * 0.4))), 1));
        end if;
        if nw <> w then
          changes := changes || jsonb_build_object('block', b.key, 'signal', s->>'k', 'from', w, 'to', nw,
                       'fit_avg', round(mf, 2), 'no_fit_avg', round(mn, 2));
          s := jsonb_set(s, '{w}', to_jsonb(nw));
        end if;
      end if;
      sigs := sigs || s;
    end loop;
    newblocks := newblocks || jsonb_build_object(b.key, jsonb_set(b.value, '{signals}', sigs));
  end loop;
  return jsonb_build_object('ready', true, 'fit', nfit, 'no_fit', nno, 'changes', changes,
                            'config', jsonb_set(m.config, '{blocks}', newblocks));
end $$;

-- ------------------------------------------------------------ (1) backtest
-- Ranks a sample (labelled candidates + top profiles by Trust Score) under a model, optionally against another version.
create or replace function public.recruiter_backtest(p_model_id uuid, p_compare_id uuid default null) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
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
    (select id from public.profiles where id <> me and coalesce(role, '') not in ('recruiter','admin')
       order by trust_score desc nulls last limit 30)
  ) x;
  with s as (
    select p.id, p.full_name, p.avatar_url, f.verdict,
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
end $$;

revoke all on function public.norm_skill(text), public.recruiter_signal_points(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.norm_skill(text), public.recruiter_signal_points(uuid, jsonb) to service_role;
revoke all on function public.recruiter_set_feedback(bigint, uuid, text), public.recruiter_suggest_weights(uuid),
  public.recruiter_backtest(uuid, uuid) from public, anon;
grant execute on function public.recruiter_set_feedback(bigint, uuid, text), public.recruiter_suggest_weights(uuid),
  public.recruiter_backtest(uuid, uuid) to authenticated;
