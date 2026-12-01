-- Applied to the live project on 2026-12-01.
-- Chat attachments live at chat_media/<conversation id>/<file>. Only participants
-- of that conversation may upload or read them.
drop policy if exists "Authenticated users can view chat media" on storage.objects;
drop policy if exists "Authenticated users can upload chat media" on storage.objects;
drop policy if exists "Participants can view chat media" on storage.objects;
drop policy if exists "Participants can upload chat media" on storage.objects;

create policy "Participants can view chat media" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat_media'
    and (storage.foldername(objects.name))[1] = 'chat_media'
    and exists (
      select 1 from public.conversation_participants cp
      where cp.user_id = (select auth.uid())
        and cp.conversation_id::text = (storage.foldername(objects.name))[2]
    )
  );

create policy "Participants can upload chat media" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat_media'
    and (storage.foldername(objects.name))[1] = 'chat_media'
    and exists (
      select 1 from public.conversation_participants cp
      where cp.user_id = (select auth.uid())
        and cp.conversation_id::text = (storage.foldername(objects.name))[2]
    )
  );
