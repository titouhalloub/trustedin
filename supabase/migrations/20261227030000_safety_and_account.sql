-- Blocking, reporting, account deletion requests and email preferences.

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;
-- Only the person who blocked can see it; the other side is never told.
drop policy if exists "Members manage their own blocks" on public.user_blocks;
create policy "Members manage their own blocks" on public.user_blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

create or replace function public.is_blocked_between(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select exists (select 1 from public.user_blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a))
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to service_role;

create or replace function public.trg_refuse_blocked() returns trigger
language plpgsql security definer set search_path to 'pg_catalog', 'public' as $$
declare refused boolean;
begin
  if tg_table_name = 'connections' then
    refused := public.is_blocked_between(new.requester_id, new.addressee_id);
  elsif tg_table_name = 'follows' then
    refused := public.is_blocked_between(new.follower_id, new.following_id);
  else
    select exists (select 1 from public.conversation_participants cp
      where cp.conversation_id = new.conversation_id and cp.user_id <> new.sender_id
        and public.is_blocked_between(new.sender_id, cp.user_id)) into refused;
  end if;
  if refused then raise exception 'You cannot contact this member.' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists refuse_blocked on public.connections;
create trigger refuse_blocked before insert or update of status on public.connections
  for each row execute function public.trg_refuse_blocked();
drop trigger if exists refuse_blocked on public.follows;
create trigger refuse_blocked before insert on public.follows
  for each row execute function public.trg_refuse_blocked();
drop trigger if exists refuse_blocked on public.messages;
create trigger refuse_blocked before insert on public.messages
  for each row execute function public.trg_refuse_blocked();

-- Blocking someone also ends the connection and both follows.
create or replace function public.trg_block_disconnects() returns trigger
language plpgsql security definer set search_path to 'pg_catalog', 'public' as $$
begin
  delete from public.connections
    where (requester_id = new.blocker_id and addressee_id = new.blocked_id)
       or (requester_id = new.blocked_id and addressee_id = new.blocker_id);
  delete from public.follows
    where (follower_id = new.blocker_id and following_id = new.blocked_id)
       or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return null;
end $$;
drop trigger if exists block_disconnects on public.user_blocks;
create trigger block_disconnects after insert on public.user_blocks
  for each row execute function public.trg_block_disconnects();

-- Reports are written and read through the server only.
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('profile','post','job','papo')),
  target_id text not null check (char_length(target_id) between 1 and 100),
  reason text not null check (reason in ('spam','fake','harassment','scam','other')),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
create unique index if not exists content_reports_one_open
  on public.content_reports (reporter_id, target_type, target_id) where status = 'open';
create index if not exists content_reports_status_idx on public.content_reports (status, created_at);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
grant all on public.content_reports to service_role;

-- A deletion request is carried out by an admin; nothing is deleted automatically.
create table if not exists public.account_deletion_requests (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 1000),
  requested_at timestamptz not null default now()
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from anon, authenticated;
grant all on public.account_deletion_requests to service_role;

-- Off until the member turns it on.
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email_digest boolean not null default false,
  last_digest_at timestamptz
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
grant all on public.notification_preferences to service_role;
