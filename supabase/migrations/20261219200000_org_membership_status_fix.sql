-- user_organizations.status only allows pending/approved/rejected: org membership uses 'approved'.
create or replace function public.org_role(p_org bigint, p_user uuid default auth.uid())
returns text language sql stable security definer set search_path = public as $$
  select role from public.user_organizations
  where organization_id = p_org and user_id = p_user and status = 'approved' limit 1
$$;

-- Members may only ask to join as a pending viewer; an organization admin approves.
drop policy if exists "Users can join as themselves" on public.user_organizations;
create policy "Users can request to join" on public.user_organizations for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and role = 'viewer');
