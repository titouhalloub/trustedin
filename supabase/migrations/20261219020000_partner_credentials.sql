-- Approved partner organizations can issue "assessed by <partner>" credentials and confirm placements.
alter table public.organizations add column if not exists partner_status text not null default 'none';
alter table public.organizations drop constraint if exists organizations_partner_status_check;
alter table public.organizations add constraint organizations_partner_status_check check (partner_status in ('none','requested','approved','rejected'));

alter table public.professional_verifications drop constraint if exists professional_verifications_channel_check;
alter table public.professional_verifications add constraint professional_verifications_channel_check check (channel in ('email','in_app','partner'));

create table if not exists public.partner_credentials (
  id uuid primary key default gen_random_uuid(),
  partner_org_id bigint not null references public.organizations(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('language','skill','assessment','placement')),
  title text not null check (char_length(title) between 2 and 120),
  level text check (level is null or char_length(level) <= 40),
  detail text check (detail is null or char_length(detail) <= 500),
  issued_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists partner_credentials_active on public.partner_credentials (partner_org_id, candidate_id, lower(title)) where revoked_at is null;
create index if not exists partner_credentials_candidate on public.partner_credentials (candidate_id) where revoked_at is null;

alter table public.partner_credentials enable row level security;
create policy "candidate or partner members read credentials" on public.partner_credentials for select to authenticated
  using (candidate_id = (select auth.uid()) or public.org_role(partner_org_id) in ('owner','recruiter','viewer'));
-- writes only via issue_partner_credential / revoke (service role).

create or replace function public.issue_partner_credential(
  p_org bigint, p_imported uuid, p_kind text, p_title text, p_level text, p_detail text, p_issuer uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_cand uuid; v_id uuid; v_name text;
begin
  if not exists (select 1 from public.organizations where id = p_org and partner_status = 'approved') then
    raise exception 'NOT_APPROVED_PARTNER';
  end if;
  select claimed_by into v_cand from public.org_imported_candidates
   where id = p_imported and organization_id = p_org and status = 'claimed';
  if v_cand is null then raise exception 'CANDIDATE_NOT_CLAIMED'; end if;
  insert into public.partner_credentials (partner_org_id, candidate_id, kind, title, level, detail, issued_by)
  values (p_org, v_cand, p_kind, trim(p_title), nullif(trim(coalesce(p_level,'')),''), nullif(trim(coalesce(p_detail,'')),''), p_issuer)
  returning id into v_id;
  if p_kind = 'placement' then
    select name into v_name from public.organizations where id = p_org;
    -- counts once per partner as an employer confirmation (grouped by verifier_email key)
    insert into public.professional_verifications (candidate_id, status, channel, tier, weight, verifier_email, verifier_name, credit_amount, comments)
    select v_cand, 'approved', 'partner', 3, 40, 'partner:' || p_org, v_name, 0, 'Confirmed placement via ' || v_name
    where not exists (select 1 from public.professional_verifications where candidate_id = v_cand and channel = 'partner' and verifier_email = 'partner:' || p_org);
  end if;
  return v_id;
end $$;
revoke all on function public.issue_partner_credential(bigint, uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.issue_partner_credential(bigint, uuid, text, text, text, text, uuid) to service_role;
