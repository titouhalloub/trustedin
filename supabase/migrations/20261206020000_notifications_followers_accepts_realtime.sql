-- Applied to the live project on 2026-12-06 (same SQL as the migration recorded there).
-- Live notifications, plus notifications for new followers and accepted connections.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

create or replace function public.notify_new_follower()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.follower_id is distinct from new.following_id then
    insert into public.notifications (user_id, actor_id, type)
    values (new.following_id, new.follower_id, 'new_follower');
  end if;
  return new;
end;
$$;

create or replace function public.notify_connection_accepted()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if old.status is distinct from 'accepted' and new.status = 'accepted' then
    insert into public.notifications (user_id, actor_id, type, entity_id)
    values (new.requester_id, new.addressee_id, 'connection_accepted', new.id);
  end if;
  return new;
end;
$$;

revoke execute on function public.notify_new_follower() from public, anon, authenticated;
revoke execute on function public.notify_connection_accepted() from public, anon, authenticated;

drop trigger if exists on_new_follower_notify on public.follows;
create trigger on_new_follower_notify
  after insert on public.follows
  for each row execute function public.notify_new_follower();

drop trigger if exists on_connection_accepted_notify on public.connections;
create trigger on_connection_accepted_notify
  after update on public.connections
  for each row execute function public.notify_connection_accepted();
