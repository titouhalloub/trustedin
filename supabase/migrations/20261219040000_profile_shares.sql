-- Candidate-created, revocable share links for a client-ready verified profile.
alter table public.organizations add column if not exists contact_email text check (contact_email is null or char_length(contact_email) <= 200);

create table if not exists public.profile_shares (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  org_id bigint references public.organizations(id) on delete set null,
  lang text not null default 'en' check (lang in ('en','fr')),
  views int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  revoked_at timestamptz
);
create index if not exists profile_shares_candidate on public.profile_shares (candidate_id);
alter table public.profile_shares enable row level security;
create policy "candidate reads own shares" on public.profile_shares for select to authenticated using (candidate_id = (select auth.uid()));
-- create/revoke/view-count go through server routes (service role).
