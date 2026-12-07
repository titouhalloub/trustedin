-- Trust Score v2: one server-side function, versioned and explainable.
-- Blocks (max): identity 300, open source 200, network 150, completeness 150,
-- outreach & engagement 100, recent activity 100 = 1000.
-- Unverified (no KYC) accounts are capped at 399 ("Contributor").

alter table public.profiles add column if not exists years_experience integer
  check (years_experience is null or (years_experience between 0 and 60));

alter table public.connections add column if not exists note text
  check (note is null or char_length(note) <= 300);

alter table public.github_profiles
  add column if not exists merged_prs integer not null default 0,
  add column if not exists recent_contributions integer not null default 0,
  add column if not exists total_stars integer not null default 0,
  add column if not exists original_repos integer not null default 0;

-- Users must not be able to write their own GitHub quality stats.
create or replace function public.protect_github_stats()
returns trigger language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.followers := 0; new.public_repos := 0; new.merged_prs := 0;
      new.recent_contributions := 0; new.total_stars := 0; new.original_repos := 0;
    else
      new.followers := old.followers; new.public_repos := old.public_repos;
      new.merged_prs := old.merged_prs; new.recent_contributions := old.recent_contributions;
      new.total_stars := old.total_stars; new.original_repos := old.original_repos;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_github_stats on public.github_profiles;
create trigger protect_github_stats before insert or update on public.github_profiles
  for each row execute function public.protect_github_stats();

create table if not exists public.trust_score_breakdowns (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  version integer not null,
  total integer not null,
  capped boolean not null default false,
  blocks jsonb not null,
  computed_at timestamptz not null default now()
);
alter table public.trust_score_breakdowns enable row level security;
drop policy if exists "Breakdowns are readable by signed-in users" on public.trust_score_breakdowns;
create policy "Breakdowns are readable by signed-in users" on public.trust_score_breakdowns
  for select to authenticated using (true);

create or replace function public.refresh_trust_score(p_id uuid)
returns void language plpgsql security definer
set search_path to 'pg_catalog','public','auth' as $$
declare
  p public.profiles%rowtype;
  gh public.github_profiles%rowtype;
  u auth.users%rowtype;
  has_gh boolean; has_li boolean; verified boolean;
  id_s int := 0; os_s int := 0; nw_s int := 0; cp_s int := 0; oe_s int := 0; ac_s int := 0;
  id_tips text[] := '{}'; os_tips text[] := '{}'; nw_tips text[] := '{}';
  cp_tips text[] := '{}'; oe_tips text[] := '{}'; ac_tips text[] := '{}';
  conns int; foll int; sent int; sent_noted int; accepted int; sent_week int; posts90 int;
  last_act timestamptz; days_idle numeric;
  total int; capped boolean := false; old_total int; old_exists boolean;
  blocks jsonb;
begin
  select * into p from public.profiles where id = p_id;
  if not found then return; end if;
  select * into u from auth.users where id = p_id;
  select * into gh from public.github_profiles where id = p_id;
  has_gh := found;
  has_li := exists (select 1 from auth.identities i where i.user_id = p_id
                    and i.provider in ('linkedin','linkedin_oidc'));
  verified := p.verification_level = 'verified';

  -- Identity (max 300)
  if u.email_confirmed_at is not null then id_s := id_s + 40; else id_tips := array_append(id_tips, 'Confirm your email (+40)'::text); end if;
  if has_li then id_s := id_s + 60; else id_tips := array_append(id_tips, 'Connect LinkedIn (+60)'::text); end if;
  if has_gh then id_s := id_s + 30; else id_tips := array_append(id_tips, 'Connect GitHub (+30)'::text); end if;
  if verified then id_s := id_s + 170; else id_tips := array_append(id_tips, 'Verify your identity (+170, lifts the Contributor cap)'::text); end if;

  -- Open source (max 200): quality and recency, not follower counts
  if has_gh then
    os_s := least(80, coalesce(gh.merged_prs,0) * 8)
          + least(60, coalesce(gh.recent_contributions,0) / 5)
          + least(40, round(10 * ln(1 + coalesce(gh.total_stars,0)))::int)
          + least(20, coalesce(gh.original_repos,0) * 4);
    os_s := least(200, os_s);
    if coalesce(gh.merged_prs,0) < 10 then os_tips := array_append(os_tips, 'Get pull requests merged into other open-source projects (up to +80)'::text); end if;
    if coalesce(gh.recent_contributions,0) < 300 then os_tips := array_append(os_tips, 'Contribute regularly: recent activity counts (up to +60)'::text); end if;
  else
    os_tips := array_append(os_tips, 'Connect GitHub to earn open-source points (up to +200)'::text);
  end if;

  -- Network (max 150)
  select count(*) into conns from public.connections c
    where c.status = 'accepted' and p_id in (c.requester_id, c.addressee_id);
  select count(*) into foll from public.follows f where f.following_id = p_id;
  nw_s := least(150, round(40 * ln(1 + conns * 3 + foll * 1.5))::int);
  if conns < 10 then nw_tips := array_append(nw_tips, 'Grow your connections, especially with recruiters and peers (up to +150)'::text); end if;

  -- Completeness (max 150)
  if coalesce(p.avatar_url,'') <> '' then cp_s := cp_s + 20; else cp_tips := array_append(cp_tips, 'Add a profile photo (+20)'::text); end if;
  if char_length(coalesce(p.headline,'')) >= 10 then cp_s := cp_s + 25; else cp_tips := array_append(cp_tips, 'Write a keyword-rich headline (+25)'::text); end if;
  if char_length(coalesce(p.bio,'')) >= 80 then cp_s := cp_s + 25; else cp_tips := array_append(cp_tips, 'Write an About section of 80+ characters (+25)'::text); end if;
  if coalesce(p.location,'') <> '' then cp_s := cp_s + 10; else cp_tips := array_append(cp_tips, 'Add your location (+10)'::text); end if;
  if coalesce(p.industry,'') <> '' then cp_s := cp_s + 10; else cp_tips := array_append(cp_tips, 'Add your industry (+10)'::text); end if;
  if coalesce(array_length(p.tags,1),0) >= 3 then cp_s := cp_s + 15; else cp_tips := array_append(cp_tips, 'Add at least 3 skills (+15)'::text); end if;
  if coalesce(array_length(p.languages,1),0) >= 1 then cp_s := cp_s + 5; else cp_tips := array_append(cp_tips, 'Add languages (+5)'::text); end if;
  if coalesce(p.banner_url,'') <> '' then cp_s := cp_s + 10; else cp_tips := array_append(cp_tips, 'Add a banner image (+10)'::text); end if;
  if p.years_experience is not null then cp_s := cp_s + 10; else cp_tips := array_append(cp_tips, 'Add your years of experience (+10)'::text); end if;
  if coalesce(p.github_username,'') <> '' or has_gh then cp_s := cp_s + 20; else cp_tips := array_append(cp_tips, 'Link your GitHub username (+20)'::text); end if;

  -- Outreach & engagement (max 100)
  select count(*), count(*) filter (where note is not null and char_length(btrim(note)) >= 10),
         count(*) filter (where status = 'accepted'),
         count(*) filter (where created_at > now() - interval '7 days')
    into sent, sent_noted, accepted, sent_week
    from public.connections where requester_id = p_id;
  select count(*) into posts90 from public.posts
    where author_id = p_id and created_at > now() - interval '90 days';
  oe_s := least(40, sent_noted * 8);
  if sent >= 3 then oe_s := oe_s + round(40 * accepted::numeric / sent)::int; end if;
  oe_s := oe_s + least(20, posts90 * 5);
  if sent_week > 30 and sent > 0 and accepted::numeric / sent < 0.10 then
    oe_s := greatest(0, oe_s - 30);
    oe_tips := array_append(oe_tips, 'Too many unanswered invitations lowers this block: personalise them'::text);
  end if;
  if sent_noted < 5 then oe_tips := array_append(oe_tips, 'Send connection invitations with a personal note (+8 each, up to +40)'::text); end if;
  if posts90 < 4 then oe_tips := array_append(oe_tips, 'Post regularly (up to +20)'::text); end if;

  -- Recent activity (max 100): full for 14 days, then -2 per idle day
  select greatest(u.last_sign_in_at,
                  (select max(created_at) from public.posts where author_id = p_id),
                  (select max(created_at) from public.connections where requester_id = p_id))
    into last_act;
  days_idle := extract(epoch from (now() - coalesce(last_act, p.created_at))) / 86400;
  ac_s := greatest(0, 100 - greatest(0, floor(days_idle - 14))::int * 2);
  if ac_s < 100 then ac_tips := array_append(ac_tips, 'Come back and engage: inactivity lowers this block'::text); end if;

  total := id_s + os_s + nw_s + cp_s + oe_s + ac_s;
  if not verified and total > 399 then total := 399; capped := true; end if;
  total := greatest(0, least(1000, total));

  blocks := jsonb_build_object(
    'identity', jsonb_build_object('score', id_s, 'max', 300, 'tips', to_jsonb(id_tips)),
    'open_source', jsonb_build_object('score', os_s, 'max', 200, 'tips', to_jsonb(os_tips)),
    'network', jsonb_build_object('score', nw_s, 'max', 150, 'tips', to_jsonb(nw_tips)),
    'completeness', jsonb_build_object('score', cp_s, 'max', 150, 'tips', to_jsonb(cp_tips)),
    'outreach', jsonb_build_object('score', oe_s, 'max', 100, 'tips', to_jsonb(oe_tips)),
    'activity', jsonb_build_object('score', ac_s, 'max', 100, 'tips', to_jsonb(ac_tips)));

  select exists (select 1 from public.trust_score_breakdowns where user_id = p_id) into old_exists;
  old_total := coalesce(p.trust_score, 0);

  update public.profiles set trust_score = total,
    badge_level = case when total >= 800 then 'Authority' when total >= 600 then 'Highly Trusted'
                       when total >= 400 then 'Trusted' when total >= 200 then 'Contributor' else 'Newcomer' end
    where id = p_id;

  insert into public.trust_score_breakdowns as b (user_id, version, total, capped, blocks, computed_at)
    values (p_id, 2, total, capped, blocks, now())
    on conflict (user_id) do update set version = 2, total = excluded.total,
      capped = excluded.capped, blocks = excluded.blocks, computed_at = now();

  if total <> old_total or not old_exists then
    insert into public.score_history (user_id, reason, delta, new_score, details)
      values (p_id, case when old_exists then 'engagement_quality' else 'initial_calculation' end::score_change_reason,
              total - old_total, total, jsonb_build_object('version', 2, 'capped', capped));
  end if;
end $$;

create or replace function public.calculate_and_update_trust_score(profile_id uuid)
returns void language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if (select auth.uid()) is not null and (select auth.uid()) <> profile_id then
    raise exception 'Cannot recalculate another user trust score' using errcode = '42501';
  end if;
  perform public.refresh_trust_score(profile_id);
end $$;

revoke all on function public.refresh_trust_score(uuid) from public, anon, authenticated;
grant execute on function public.refresh_trust_score(uuid) to service_role;

-- Keep scores fresh on the events that feed them.
create or replace function public.trg_refresh_score_connections()
returns trigger language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if tg_op <> 'DELETE' then
    perform public.refresh_trust_score(new.requester_id);
    perform public.refresh_trust_score(new.addressee_id);
  else
    perform public.refresh_trust_score(old.requester_id);
    perform public.refresh_trust_score(old.addressee_id);
  end if;
  return null;
end $$;
drop trigger if exists refresh_score_connections on public.connections;
create trigger refresh_score_connections after insert or update or delete on public.connections
  for each row execute function public.trg_refresh_score_connections();

create or replace function public.trg_refresh_score_posts()
returns trigger language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin perform public.refresh_trust_score(new.author_id); return null; end $$;
create or replace function public.trg_refresh_score_id()
returns trigger language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin perform public.refresh_trust_score(new.id); return null; end $$;

drop trigger if exists refresh_score_posts on public.posts;
create trigger refresh_score_posts after insert on public.posts
  for each row execute function public.trg_refresh_score_posts();
drop trigger if exists refresh_score_github on public.github_profiles;
create trigger refresh_score_github after insert or update on public.github_profiles
  for each row execute function public.trg_refresh_score_id();
drop trigger if exists refresh_score_profile on public.profiles;
create trigger refresh_score_profile
  after update of headline, bio, avatar_url, location, industry, tags, languages, banner_url,
                  github_username, years_experience, verification_level on public.profiles
  for each row execute function public.trg_refresh_score_id();

-- One-time recompute for existing profiles.
do $$ declare r record; begin
  for r in select id from public.profiles loop perform public.refresh_trust_score(r.id); end loop;
end $$;
