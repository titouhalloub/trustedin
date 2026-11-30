-- Applied to the live project on 2026-11-30.
-- 1. Stop outsiders editing admin profiles; give real admins a correct policy
drop policy if exists "Admins full access on profiles" on public.profiles;
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = ''
  as $f$ select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin') $f$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
drop policy if exists "Admins can update profiles" on public.profiles;
create policy "Admins can update profiles" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- 2. Only server workflows write professional verifications
revoke insert, update, delete on public.professional_verifications from anon, authenticated;
-- 3. Users may only create pending submissions
drop policy if exists "Submissions start pending" on public.verification_submissions;
create policy "Submissions start pending" on public.verification_submissions
  as restrictive for insert to authenticated
  with check (status = 'pending' and reviewed_at is null and provider_event_id is null);
-- 4. Identity documents are no longer publicly downloadable
update storage.buckets set public = false where id = 'verification-documents';
