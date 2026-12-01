-- Applied to the live project on 2026-12-01 (version 20261201232108).
-- The chat screens subscribe to new rows in public.messages; the table was not published to Realtime.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
