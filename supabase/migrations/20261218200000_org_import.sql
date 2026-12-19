-- Team organizations + bulk candidate import (invite-to-claim).
alter table public.user_organizations add column if not exists role text not null default 'recruiter';
alter table public.user_organizations drop constraint if exists user_organizations_role_check;
alter table public.user_organizations add constraint user_organizations_role_check check (role in ('owner','recruiter','viewer'));
alter table public.recruiter_projects add column if not exists org_id bigint references public.organizations(id) on delete set null;

create or replace function public.org_role(p_org bigint, p_user uuid default auth.uid())
returns text language sql stable security definer set search_path = public as $$
  select role from public.user_organizations
  where organization_id = p_org and user_id = p_user and status = 'active' limit 1
$$;
revoke all on function public.org_role(bigint, uuid) from public, anon;
grant execute on function public.org_role(bigint, uuid) to authenticated, service_role;

create table if not exists public.org_imported_candidates (
  id uuid primary key default gen_random_uuid(),
  organization_id bigint not null references public.organizations(id) on delete cascade,
  imported_by uuid references auth.users(id) on delete set null,
  email text not null,
  full_name text not null,
  headline text,
  location text,
  skills text[] not null default '{}',
  languages text[] not null default '{}',
  years_experience int,
  status text not null default 'pending' check (status in ('pending','invited','claimed','declined')),
  invite_token_hash text,
  invited_at timestamptz,
  expires_at timestamptz,
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists org_imported_candidates_org_email on public.org_imported_candidates (organization_id, lower(email));
create index if not exists org_imported_candidates_token on public.org_imported_candidates (invite_token_hash) where invite_token_hash is not null;

-- Private to the importing organization: only its owners/recruiters can read; nothing else (search never touches this table).
alter table public.org_imported_candidates enable row level security;
create policy "org members read imports" on public.org_imported_candidates for select to authenticated
  using (public.org_role(organization_id) in ('owner','recruiter','viewer'));
create policy "org staff delete imports" on public.org_imported_candidates for delete to authenticated
  using (public.org_role(organization_id) in ('owner','recruiter'));
-- inserts/updates go through server routes (service role) that check the role.
