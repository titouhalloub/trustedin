-- PROPOSED, NOT APPLIED, NOT TESTED. Review, then test with two accounts before applying.
-- Device registry and public prekeys for end-to-end encrypted messaging.
-- Clients never write these tables directly: every change goes through a function that checks auth.uid().

create table if not exists public.message_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id int not null check (device_id between 1 and 5),
  -- Filled in by provision_message_identity right after registration.
  registration_id int check (registration_id between 1 and 16380),
  identity jsonb,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, device_id)
);

create table if not exists public.message_prekeys (
  user_id uuid not null,
  device_id int not null,
  key_type text not null check (key_type in ('ec_signed', 'ec_one_time', 'kem_last_resort', 'kem_one_time')),
  key_id int not null check (key_id >= 0),
  public_key text not null check (length(public_key) between 16 and 4096),
  signature text check (signature is null or length(signature) between 16 and 512),
  created_at timestamptz not null default now(),
  primary key (user_id, device_id, key_type, key_id),
  foreign key (user_id, device_id) references public.message_devices (user_id, device_id) on delete cascade,
  check ((key_type in ('ec_signed', 'kem_last_resort')) = (signature is not null))
);
create index if not exists message_prekeys_pick on public.message_prekeys (user_id, device_id, key_type, created_at);

alter table public.message_devices enable row level security;
alter table public.message_prekeys enable row level security;
revoke all on public.message_devices, public.message_prekeys from anon, authenticated;
grant select on public.message_devices to authenticated;
create policy own_devices_select on public.message_devices for select to authenticated
  using (user_id = (select auth.uid()));
-- message_prekeys has no policy and no grant: only the functions below can touch it.

-- Registers this browser as a new device and returns its number (1 to 5). Pass a number to claim a specific free one.
create or replace function public.register_message_device(p_device_id int default null)
returns int language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if uid is null then raise exception 'sign in required'; end if;
  if p_device_id is not null then
    if p_device_id not between 1 and 5 then raise exception 'invalid device number'; end if;
    n := p_device_id;
  else
    select min(g) into n from generate_series(1, 5) g
      where not exists (select 1 from public.message_devices d where d.user_id = uid and d.device_id = g);
  end if;
  if n is null then raise exception 'device limit reached (5): remove a device first'; end if;
  insert into public.message_devices (user_id, device_id) values (uid, n) on conflict do nothing;
  return n;
end $$;

-- Sets the account identity for one of the caller's devices. Every device of an account must carry the same identity,
-- and it cannot be changed here (rotation is a separate decision).
create or replace function public.provision_message_identity(p_device_id int, p_registration_id int, p_identity jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'sign in required'; end if;
  if jsonb_typeof(p_identity) <> 'object' or p_identity->>'version' <> '1'
     or length(coalesce(p_identity->>'x25519PublicKey', '')) not between 40 and 100
     or length(coalesce(p_identity->>'ed25519PublicKey', '')) not between 40 and 100 then
    raise exception 'invalid identity';
  end if;
  if exists (select 1 from public.message_devices d where d.user_id = uid and d.identity is not null and d.identity <> p_identity) then
    raise exception 'identity already set; rotation is not supported';
  end if;
  update public.message_devices set identity = p_identity, registration_id = p_registration_id
    where user_id = uid and device_id = p_device_id and (identity is null or identity = p_identity);
  if not found then raise exception 'unknown device or identity already set'; end if;
end $$;

-- Removes a device and its keys. Its number can be reused by a new device (with a new identity key).
create or replace function public.revoke_message_device(p_device_id int)
returns void language sql security definer set search_path = '' as $$
  delete from public.message_devices where user_id = (select auth.uid()) and device_id = p_device_id;
$$;

-- Uploads public prekeys for one of the caller's devices.
-- p_keys: [{"key_type": "...", "key_id": 1, "public_key": "...", "signature": "..."}], at most 120 per call.
create or replace function public.upload_message_prekeys(p_device_id int, p_keys jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'sign in required'; end if;
  if not exists (select 1 from public.message_devices where user_id = uid and device_id = p_device_id) then
    raise exception 'unknown device';
  end if;
  if jsonb_typeof(p_keys) <> 'array' or jsonb_array_length(p_keys) > 120 then raise exception 'at most 120 keys per call'; end if;
  insert into public.message_prekeys (user_id, device_id, key_type, key_id, public_key, signature)
    select uid, p_device_id, k.key_type, k.key_id, k.public_key, k.signature
    from jsonb_to_recordset(p_keys) as k(key_type text, key_id int, public_key text, signature text)
    on conflict do nothing;
  -- keep only the two newest signed and last-resort keys
  delete from public.message_prekeys p
    where p.user_id = uid and p.device_id = p_device_id and p.key_type in ('ec_signed', 'kem_last_resort')
      and (p.key_id) not in (
        select q.key_id from public.message_prekeys q
        where q.user_id = uid and q.device_id = p_device_id and q.key_type = p.key_type
        order by q.created_at desc limit 2);
  if (select count(*) from public.message_prekeys where user_id = uid and device_id = p_device_id) > 400 then
    raise exception 'too many stored keys for this device';
  end if;
end $$;

-- True when the caller and the target share a conversation (or are the same person).
create or replace function public.shares_conversation_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) = p_user or exists (
    select 1 from public.conversation_participants a
    join public.conversation_participants b on b.conversation_id = a.conversation_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user);
$$;

-- Lists a contact's devices so a message can be encrypted for each one.
create or replace function public.list_message_devices(p_user uuid)
returns table (device_id int, registration_id int, identity jsonb)
language sql security definer set search_path = '' as $$
  select d.device_id, d.registration_id, d.identity
  from public.message_devices d
  where d.user_id = p_user and d.identity is not null and public.shares_conversation_with(p_user)
  order by d.device_id;
$$;

-- A contact's account identity (the same on all their devices).
create or replace function public.get_message_identity(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select d.identity from public.message_devices d
  where d.user_id = p_user and d.identity is not null and public.shares_conversation_with(p_user)
  order by d.device_id limit 1;
$$;

-- Key counts and ages for one of the caller's own devices (so the client knows when to publish more).
create or replace function public.message_prekey_inventory(p_device_id int)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ec_signed', (select jsonb_build_object('key_id', key_id, 'created_at_ms', (extract(epoch from created_at) * 1000)::bigint, 'public_key', public_key)
                  from public.message_prekeys where user_id = (select auth.uid()) and device_id = p_device_id and key_type = 'ec_signed' order by created_at desc limit 1),
    'kem_last_resort', (select jsonb_build_object('key_id', key_id, 'created_at_ms', (extract(epoch from created_at) * 1000)::bigint, 'public_key', public_key)
                  from public.message_prekeys where user_id = (select auth.uid()) and device_id = p_device_id and key_type = 'kem_last_resort' order by created_at desc limit 1),
    'ec_one_time_count', (select count(*) from public.message_prekeys where user_id = (select auth.uid()) and device_id = p_device_id and key_type = 'ec_one_time'),
    'kem_one_time_count', (select count(*) from public.message_prekeys where user_id = (select auth.uid()) and device_id = p_device_id and key_type = 'kem_one_time'));
$$;

-- Returns one device's keys for starting a conversation and uses up one one-time key of each kind.
create or replace function public.fetch_prekey_bundle(p_user uuid, p_device_id int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare dev public.message_devices; signed record; last_resort record; ec1 record; kem1 record;
begin
  if not public.shares_conversation_with(p_user) then return null; end if;
  select * into dev from public.message_devices where user_id = p_user and device_id = p_device_id;
  if not found or dev.identity is null then return null; end if;
  select key_id, public_key, signature into signed from public.message_prekeys
    where user_id = p_user and device_id = p_device_id and key_type = 'ec_signed' order by created_at desc limit 1;
  select key_id, public_key, signature into last_resort from public.message_prekeys
    where user_id = p_user and device_id = p_device_id and key_type = 'kem_last_resort' order by created_at desc limit 1;
  with pick as (select ctid from public.message_prekeys
      where user_id = p_user and device_id = p_device_id and key_type = 'ec_one_time'
      order by created_at limit 1 for update skip locked)
    delete from public.message_prekeys m using pick where m.ctid = pick.ctid
    returning m.key_id, m.public_key into ec1;
  with pick as (select ctid from public.message_prekeys
      where user_id = p_user and device_id = p_device_id and key_type = 'kem_one_time'
      order by created_at limit 1 for update skip locked)
    delete from public.message_prekeys m using pick where m.ctid = pick.ctid
    returning m.key_id, m.public_key into kem1;
  if signed.key_id is null or last_resort.key_id is null then return null; end if;
  return jsonb_build_object(
    'registration_id', dev.registration_id, 'device_id', dev.device_id, 'identity', dev.identity,
    'ec_signed', to_jsonb(signed), 'kem_last_resort', to_jsonb(last_resort),
    'ec_one_time', case when ec1.key_id is null then null else to_jsonb(ec1) end,
    'kem_one_time', case when kem1.key_id is null then null else to_jsonb(kem1) end);
end $$;

revoke all on function public.register_message_device(int), public.provision_message_identity(int, int, jsonb),
  public.revoke_message_device(int), public.upload_message_prekeys(int, jsonb), public.shares_conversation_with(uuid),
  public.list_message_devices(uuid), public.get_message_identity(uuid), public.message_prekey_inventory(int),
  public.fetch_prekey_bundle(uuid, int) from public, anon;
grant execute on function public.register_message_device(int), public.provision_message_identity(int, int, jsonb),
  public.revoke_message_device(int), public.upload_message_prekeys(int, jsonb), public.shares_conversation_with(uuid),
  public.list_message_devices(uuid), public.get_message_identity(uuid), public.message_prekey_inventory(int),
  public.fetch_prekey_bundle(uuid, int) to authenticated;
