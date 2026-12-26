-- Associate job listings with an organization while preserving the recruiter account as owner.
alter table public.jobs
  add column if not exists organization_id bigint
  references public.organizations(id) on delete set null;

create index if not exists jobs_organization_id_idx
  on public.jobs (organization_id)
  where organization_id is not null;

-- A recruiter may publish under an organization only if they are an approved/active
-- owner or recruiter in that organization. Keep legacy personal jobs unaffected.
create or replace function public.validate_job_organization_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.organization_id is not null and not exists (
    select 1
    from public.user_organizations uo
    where uo.organization_id = new.organization_id
      and uo.user_id = new.recruiter_id
      and uo.status in ('approved', 'active')
      and uo.role in ('owner', 'recruiter')
  ) then
    raise exception 'RECRUITER_NOT_MEMBER_OF_ORGANIZATION';
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_validate_organization_membership on public.jobs;
create trigger jobs_validate_organization_membership
before insert or update of organization_id, recruiter_id on public.jobs
for each row execute function public.validate_job_organization_membership();
