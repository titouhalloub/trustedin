-- GitHub repository quality for recruiter scoring: public, original (non-fork, non-archived) repos per user,
-- filled by /api/sync-github with the service role. Never stores private repositories.
create table if not exists public.github_repos (
  user_id uuid not null references public.profiles(id) on delete cascade,
  repo_id bigint not null,
  name text not null,
  description text,
  language text,
  stars integer not null default 0,
  forks integer not null default 0,
  pushed_at timestamptz,
  topics text[] not null default '{}',
  primary key (user_id, repo_id)
);
create index if not exists github_repos_user_idx on public.github_repos (user_id);
alter table public.github_repos enable row level security;
revoke all on public.github_repos from anon, authenticated;

create or replace function public.scoring_signal_keys()
returns text[] language sql immutable as $$
  select array['email_verified','linkedin_linked','github_linked','kyc_verified','employer_confirmations',
    'github_merged_prs','github_recent_contributions','github_stars','github_original_repos',
    'network_weighted','accepted_connections','endorsements_received','recommendations_received',
    'noted_requests','acceptance_rate','posts_90d','post_engagement_90d','spam_flag','idle_days_over_14',
    'links_portfolio','links_certification','links_case_study','skills_count','experiences_count','education_count',
    'has_avatar','has_headline','has_bio','has_location','has_industry','has_3_skills','has_language',
    'has_banner','has_years_experience','has_github_username',
    'skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag',
    'semantic_match',
    'github_language_match','github_repo_keyword_match','github_active_repos','github_top_repo_stars']
$$;

create or replace function public.scoring_param_keys()
returns text[] language sql immutable as $$
  select array['skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag','semantic_match',
    'github_language_match','github_repo_keyword_match','github_active_repos','github_top_repo_stars']
$$;

create or replace function public.recruiter_signal(p_user uuid, k text, args jsonb)
returns numeric
language plpgsql
stable security definer
set search_path to 'pg_catalog', 'public', 'extensions'
as $function$
declare p public.profiles%rowtype; wanted text[]; have text[]; total int; hit int; hay text; v numeric := 0;
        sim numeric; fl numeric; ce numeric;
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
    when 'semantic_match' then
      select 1 - (pe.embedding <=> q.embedding) into sim
        from public.profile_embeddings pe, public.scoring_query_embeddings q
       where pe.user_id = p_user and q.hash = public.semantic_query_hash(args->>'query');
      if sim is not null then
        fl := coalesce((args->>'floor')::numeric, 0.75);
        ce := coalesce((args->>'ceil')::numeric, 0.90);
        if ce > fl then v := greatest(0, least(1, (sim - fl) / (ce - fl))); end if;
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
    -- Share of the wanted languages the candidate really ships in public repos: 1 if used in a repo pushed in the
    -- last 24 months, 0.5 if only in older repos.
    when 'github_language_match' then
      select coalesce(array_agg(public.norm_skill(x)) filter (where btrim(x) <> ''), '{}') into wanted
        from jsonb_array_elements_text(coalesce(args->'languages', '[]'::jsonb)) x;
      total := coalesce(array_length(wanted, 1), 0);
      if total > 0 then
        select coalesce(sum(case
            when exists (select 1 from public.github_repos r where r.user_id = p_user and r.language is not null
                           and public.norm_skill(r.language) = w and r.pushed_at > now() - interval '24 months') then 1
            when exists (select 1 from public.github_repos r where r.user_id = p_user and r.language is not null
                           and public.norm_skill(r.language) = w) then 0.5
            else 0 end), 0) into v from unnest(wanted) w;
        v := v / total;
      end if;
    -- Share of the wanted keywords found in the names, descriptions or topics of the candidate's public repos.
    when 'github_repo_keyword_match' then
      select coalesce(array_agg(lower(btrim(x))) filter (where btrim(x) <> ''), '{}') into wanted
        from jsonb_array_elements_text(coalesce(args->'keywords', '[]'::jsonb)) x;
      total := coalesce(array_length(wanted, 1), 0);
      if total > 0 then
        select coalesce(string_agg(lower(coalesce(r.name, '') || ' ' || coalesce(r.description, '') || ' ' || array_to_string(r.topics, ' ')), ' '), '')
          into hay from public.github_repos r where r.user_id = p_user;
        select count(*) into hit from unnest(wanted) w where position(w in hay) > 0;
        v := hit::numeric / total;
      end if;
    -- Public original repos pushed in the last 12 months (ignores dormant ones).
    when 'github_active_repos' then
      select count(*) into v from public.github_repos where user_id = p_user and pushed_at > now() - interval '12 months';
    -- Stars on the best repo (one strong project beats many empty ones). Use with the log curve.
    when 'github_top_repo_stars' then
      select coalesce(max(stars), 0) into v from public.github_repos where user_id = p_user;
    else v := 0;
  end case;
  return v;
end $function$;
