-- PROPOSED, NOT APPLIED, NOT TESTED. Review before running.
-- Holds end-to-end encrypted envelopes for offline recipients, for at most 30 days.
-- The server never sees plaintext. Nothing writes here until the client encryption layer exists.
create table if not exists public.encrypted_message_queue (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  sender_device_id int not null,
  recipient_device_id int not null,
  ciphertext bytea not null check (octet_length(ciphertext) between 1 and 65536),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  check (sender_id <> recipient_id)
);
create index if not exists encrypted_message_queue_inbox
  on public.encrypted_message_queue (recipient_id, recipient_device_id, created_at);
create index if not exists encrypted_message_queue_expiry
  on public.encrypted_message_queue (expires_at);

alter table public.encrypted_message_queue enable row level security;
revoke all on public.encrypted_message_queue from anon, authenticated;
grant select, insert, delete on public.encrypted_message_queue to authenticated;

-- A sender may add only their own envelopes, and only inside a conversation they belong to.
-- (Adjust conversation_participants column names to the live schema before applying.)
create policy queue_insert on public.encrypted_message_queue for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.conversation_participants p
                where p.conversation_id::text = encrypted_message_queue.conversation_id::text
                  and p.user_id = (select auth.uid()))
    and exists (select 1 from public.conversation_participants p
                where p.conversation_id::text = encrypted_message_queue.conversation_id::text
                  and p.user_id = encrypted_message_queue.recipient_id));
-- Only the recipient reads and acknowledges (deletes) their envelopes. Nobody updates.
create policy queue_select on public.encrypted_message_queue for select to authenticated
  using (recipient_id = (select auth.uid()) and expires_at > now());
create policy queue_delete on public.encrypted_message_queue for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- Deletes expired envelopes. Schedule it (for example with pg_cron) once a day.
create or replace function public.purge_expired_encrypted_messages() returns bigint
language sql security definer set search_path = '' as $$
  with d as (delete from public.encrypted_message_queue where expires_at <= now() returning 1)
  select count(*) from d;
$$;
revoke all on function public.purge_expired_encrypted_messages() from public, anon, authenticated;

-- Live delivery to the recipient's open tab (polling is the backup). Only rows the recipient may select are sent.
alter publication supabase_realtime add table public.encrypted_message_queue;
