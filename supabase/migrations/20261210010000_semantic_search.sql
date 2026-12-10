-- Semantic search: profile and query embeddings (gte-small, 384 dims, generated inside Supabase by the
-- semantic-embed edge function), a similarity RPC for Candidate Search, and a semantic_match role-fit signal.
-- Embeddings are derived only from fields a recruiter can already see: headline, bio, skills, job titles.

create extension if not exists vector with schema extensions;

create table if not exists public.profile_embeddings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  content_hash text not null,
  embedding extensions.vector(384) not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.scoring_query_embeddings (
  hash text primary key,
  query text not null,
  embedding extensions.vector(384) not null,
  created_at timestamptz not null default now()
);
-- No policies: only security definer functions and the service role touch these tables.
alter table public.profile_embeddings enable row level security;
alter table public.scoring_query_embeddings enable row level security;

create or replace function public.semantic_query_hash(t text) returns text
language sql immutable as $$ select md5(lower(btrim(left(coalesce(t, ''), 1000)))) $$;

create or replace function public.profile_embedding_text(p_user uuid) returns text
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select left(btrim(concat_ws('. ',
    nullif(p.headline, ''),
    nullif(p.bio, ''),
    (select 'Skills: ' || string_agg(s.name, ', ') from public.skills s where s.user_id = p.id),
    (select 'Roles: ' || string_agg(e.title, ', ') from public.experiences e where e.user_id = p.id and coalesce(e.title, '') <> ''),
    nullif(p.industry, ''))), 2000)
  from public.profiles p where p.id = p_user
$$;

-- Profiles among p_ids that have no embedding yet or whose text changed (max 20 per call).
create or replace function public.semantic_stale_profiles(p_ids uuid[]) returns table (user_id uuid, content text, hash text)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select x.id, x.t, md5(x.t) from (
    select i as id, public.profile_embedding_text(i) as t from unnest(p_ids) i
  ) x
  left join public.profile_embeddings pe on pe.user_id = x.id
  where coalesce(x.t, '') <> '' and (pe.user_id is null or pe.content_hash <> md5(x.t))
  limit 20
$$;

create or replace function public.semantic_store_profile(p_user uuid, p_hash text, p_embedding text) returns void
language sql security definer set search_path to 'pg_catalog','public','extensions' as $$
  insert into public.profile_embeddings (user_id, content_hash, embedding)
  values (p_user, p_hash, p_embedding::extensions.vector(384))
  on conflict (user_id) do update set content_hash = excluded.content_hash, embedding = excluded.embedding, updated_at = now()
$$;

create or replace function public.semantic_store_query(p_text text, p_embedding text) returns text
language plpgsql security definer set search_path to 'pg_catalog','public','extensions' as $$
declare h text := public.semantic_query_hash(p_text);
begin
  insert into public.scoring_query_embeddings (hash, query, embedding)
  values (h, left(btrim(p_text), 1000), p_embedding::extensions.vector(384))
  on conflict (hash) do nothing;
  return h;
end $$;

-- Cosine similarity (-1..1, normally 0..1) between a stored query and candidates; for Candidate Search.
create or replace function public.recruiter_semantic_scores(p_hash text, p_candidates uuid[])
returns table (candidate_id uuid, similarity numeric)
language plpgsql stable security definer set search_path to 'pg_catalog','public','extensions' as $$
begin
  if (select auth.uid()) is null or not public.is_recruiter() then raise exception 'recruiters only' using errcode = '42501'; end if;
  if coalesce(array_length(p_candidates, 1), 0) > 50 then raise exception 'at most 50 candidates per call'; end if;
  return query
    select pe.user_id, round((1 - (pe.embedding <=> q.embedding))::numeric, 4)
      from public.profile_embeddings pe
      join public.scoring_query_embeddings q on q.hash = p_hash
     where pe.user_id = any (coalesce(p_candidates, '{}'));
end $$;

-- ------------------------------------------------------------ semantic_match signal
create or replace function public.scoring_signal_keys() returns text[] language sql immutable as $$
  select array['email_verified','linkedin_linked','github_linked','kyc_verified','employer_confirmations',
    'github_merged_prs','github_recent_contributions','github_stars','github_original_repos',
    'network_weighted','accepted_connections','endorsements_received','recommendations_received',
    'noted_requests','acceptance_rate','posts_90d','post_engagement_90d','spam_flag','idle_days_over_14',
    'links_portfolio','links_certification','links_case_study','skills_count','experiences_count','education_count',
    'has_avatar','has_headline','has_bio','has_location','has_industry','has_3_skills','has_language',
    'has_banner','has_years_experience','has_github_username',
    'skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag',
    'semantic_match']
$$;
create or replace function public.scoring_param_keys() returns text[] language sql immutable as $$
  select array['skills_match','preferred_skills_match','years_in_range','location_match','industry_match','keyword_match','open_to_work_flag','semantic_match']
$$;

-- semantic_match args: { query, floor (default 0.75), ceil (default 0.90) }. gte-small similarities for related texts
-- cluster high, so the raw cosine is mapped linearly from [floor, ceil] to [0, 1]. Returns 0 until both embeddings exist.
create or replace function public.recruiter_signal(p_user uuid, k text, args jsonb) returns numeric
language plpgsql stable security definer set search_path to 'pg_catalog','public','extensions' as $$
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
    else v := 0;
  end case;
  return v;
end $$;

revoke all on function public.semantic_query_hash(text), public.profile_embedding_text(uuid), public.semantic_stale_profiles(uuid[]),
  public.semantic_store_profile(uuid, text, text), public.semantic_store_query(text, text) from public, anon, authenticated;
grant execute on function public.semantic_query_hash(text), public.profile_embedding_text(uuid), public.semantic_stale_profiles(uuid[]),
  public.semantic_store_profile(uuid, text, text), public.semantic_store_query(text, text) to service_role;
revoke all on function public.recruiter_semantic_scores(text, uuid[]) from public, anon;
grant execute on function public.recruiter_semantic_scores(text, uuid[]) to authenticated;
