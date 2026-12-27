-- 1. Credits can no longer be overspent by sending requests at the same time, and a failed Papo is
--    refunded once at most. 2. A shared counter for rate limits.
-- Everything here is new; no existing object is changed. Only the server (service_role) can use it.

create table if not exists public.papo_charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount > 0),
  papo_id text unique,
  chat_id text,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  refunded_at timestamptz,
  check (settled_at is null or refunded_at is null)
);
create index if not exists papo_charges_user_idx on public.papo_charges (user_id);
alter table public.papo_charges enable row level security;
revoke all on public.papo_charges from anon, authenticated;
grant select, insert, update, delete on public.papo_charges to service_role;

-- Takes credits only if the balance covers them. The row lock makes simultaneous requests wait their turn.
create or replace function public.spend_credits(p_user uuid, p_amount integer)
returns integer language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare balance integer;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  select coalesce(credits, 0) into balance from public.profiles where id = p_user for update;
  if balance is null then raise exception 'PROFILE_NOT_FOUND'; end if;
  if balance < p_amount then raise exception 'INSUFFICIENT_CREDITS'; end if;
  perform public.handle_credit_transaction(p_user_id => p_user, p_amount => -p_amount, p_reason => 'premium_feature');
  select coalesce(credits, 0) into balance from public.profiles where id = p_user;
  return balance;
end $$;

create or replace function public.papo_charge_start(p_user uuid, p_amount integer)
returns uuid language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare charge uuid;
begin
  perform public.spend_credits(p_user, p_amount);
  insert into public.papo_charges (user_id, amount) values (p_user, p_amount) returning id into charge;
  return charge;
end $$;

create or replace function public.papo_charge_link(p_charge uuid, p_papo text, p_chat text)
returns void language sql security definer set search_path to 'pg_catalog','public' as $$
  update public.papo_charges set papo_id = p_papo, chat_id = p_chat where id = p_charge and papo_id is null;
$$;

-- The app was built: the charge is final.
create or replace function public.papo_charge_settle(p_papo text)
returns void language sql security definer set search_path to 'pg_catalog','public' as $$
  update public.papo_charges set settled_at = now()
   where papo_id = p_papo and settled_at is null and refunded_at is null;
$$;

-- Returns true only for the call that actually gave the credits back.
create or replace function public.papo_charge_refund(p_charge uuid default null, p_papo text default null, p_chat text default null)
returns boolean language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare c public.papo_charges%rowtype;
begin
  update public.papo_charges set refunded_at = now()
   where settled_at is null and refunded_at is null
     and ((p_charge is not null and id = p_charge)
       or (p_charge is null and p_papo is not null and papo_id = p_papo and chat_id = p_chat))
  returning * into c;
  if c.id is null then return false; end if;
  -- 'verification_reward' is the only "earn" reason the credit ledger accepts today.
  perform public.handle_credit_transaction(p_user_id => c.user_id, p_amount => c.amount, p_reason => 'verification_reward');
  return true;
end $$;

create table if not exists public.api_rate_limits (
  key text primary key,
  window_ends_at timestamptz not null,
  hits integer not null
);
create index if not exists api_rate_limits_ends_idx on public.api_rate_limits (window_ends_at);
alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from anon, authenticated;
grant select, insert, update, delete on public.api_rate_limits to service_role;

create or replace function public.consume_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare n integer;
begin
  insert into public.api_rate_limits as r (key, window_ends_at, hits)
  values (left(p_key, 200), now() + make_interval(secs => p_window_seconds), 1)
  on conflict (key) do update set
    hits = case when r.window_ends_at <= now() then 1 else r.hits + 1 end,
    window_ends_at = case when r.window_ends_at <= now() then excluded.window_ends_at else r.window_ends_at end
  returning hits into n;
  -- Clear out finished windows now and then, so the table stays small.
  if random() < 0.01 then delete from public.api_rate_limits where window_ends_at < now() - interval '1 day'; end if;
  return n <= p_max;
end $$;

revoke execute on function
  public.spend_credits(uuid, integer), public.papo_charge_start(uuid, integer),
  public.papo_charge_link(uuid, text, text), public.papo_charge_settle(text),
  public.papo_charge_refund(uuid, text, text), public.consume_rate_limit(text, integer, integer)
from public, anon, authenticated;
grant execute on function
  public.spend_credits(uuid, integer), public.papo_charge_start(uuid, integer),
  public.papo_charge_link(uuid, text, text), public.papo_charge_settle(text),
  public.papo_charge_refund(uuid, text, text), public.consume_rate_limit(text, integer, integer)
to service_role;
