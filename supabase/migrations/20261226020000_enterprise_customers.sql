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
