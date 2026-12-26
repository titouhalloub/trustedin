-- Distinguish enterprise customers from verification/recruitment partners.
-- The two capabilities are independent: an organization may hold both statuses.
alter table public.organizations
  add column if not exists customer_status text not null default 'none';

alter table public.organizations
  drop constraint if exists organizations_customer_status_check;

alter table public.organizations
  add constraint organizations_customer_status_check
  check (customer_status in ('none', 'active', 'suspended'));

create index if not exists organizations_customer_status_idx
  on public.organizations (customer_status)
  where customer_status <> 'none';

-- Only active enterprise customers may publish jobs under an organization.
-- Partner status remains independent and continues to govern partner credentials.
create or replace function public.validate_job_organization_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.organization_id is not null then
    if not exists (
      select 1
      from public.user_organizations uo
      join public.organizations o on o.id = uo.organization_id
      where uo.organization_id = new.organization_id
        and uo.user_id = new.recruiter_id
        and uo.status in ('approved', 'active')
        and uo.role in ('owner', 'recruiter')
        and o.customer_status = 'active'
    ) then
      raise exception 'ACTIVE_ENTERPRISE_MEMBERSHIP_REQUIRED';
    end if;
  end if;
  return new;
end;
$$;

-- Enterprise workspace permissions: all organization members can view jobs;
-- owners/recruiters can manage them. Personal listings keep their original rules.
drop policy if exists "Anyone can view open jobs or own recruiter jobs" on public.jobs;
create policy "View open personal and organization jobs" on public.jobs
  for select to anon, authenticated
  using (
    status = 'open'
    or recruiter_id = (select auth.uid())
    or (organization_id is not null and public.org_role(organization_id) in ('owner', 'recruiter', 'viewer'))
  );

drop policy if exists "Recruiters can insert their own jobs" on public.jobs;
create policy "Recruiters can insert personal or enterprise jobs" on public.jobs
  for insert to authenticated
  with check (
    recruiter_id = (select auth.uid())
    and (
      project_id is null
      or project_id in (select rp.id from public.recruiter_projects rp where rp.recruiter_id = (select auth.uid()))
    )
  );

drop policy if exists "Recruiters can update their own jobs" on public.jobs;
create policy "Recruiters can update personal or enterprise jobs" on public.jobs
  for update to authenticated
  using (
    recruiter_id = (select auth.uid())
    or (organization_id is not null and public.org_role(organization_id) in ('owner', 'recruiter'))
  )
  with check (
    recruiter_id = (select auth.uid())
    or (organization_id is not null and public.org_role(organization_id) in ('owner', 'recruiter'))
  );

drop policy if exists "Recruiters can delete their own jobs" on public.jobs;
create policy "Recruiters can delete personal or enterprise jobs" on public.jobs
  for delete to authenticated
  using (
    recruiter_id = (select auth.uid())
    or (organization_id is not null and public.org_role(organization_id) in ('owner', 'recruiter'))
  );
