-- Consent for existing members: an org asks, the member accepts, then partner credentials can be issued.
create table if not exists public.org_member_links (
  organization_id bigint not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  requested_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (organization_id, user_id)
);
alter table public.org_member_links enable row level security;
create policy "member reads own links" on public.org_member_links for select to authenticated
  using (user_id = (select auth.uid()));
create policy "org members read org links" on public.org_member_links for select to authenticated
  using (public.org_role(organization_id) in ('owner','recruiter','viewer'));
-- writes only through server routes (service role).

create or replace function public.issue_partner_credential_member(
  p_org bigint, p_candidate uuid, p_kind text, p_title text, p_level text, p_detail text, p_issuer uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text;
begin
  if not exists (select 1 from public.organizations where id = p_org and partner_status = 'approved') then
    raise exception 'NOT_APPROVED_PARTNER';
  end if;
  if not exists (select 1 from public.org_member_links where organization_id = p_org and user_id = p_candidate and status = 'accepted') then
    raise exception 'CANDIDATE_NOT_CLAIMED';
  end if;
  insert into public.partner_credentials (partner_org_id, candidate_id, kind, title, level, detail, issued_by)
  values (p_org, p_candidate, p_kind, trim(p_title), nullif(trim(coalesce(p_level,'')),''), nullif(trim(coalesce(p_detail,'')),''), p_issuer)
  returning id into v_id;
  if p_kind = 'placement' then
    select name into v_name from public.organizations where id = p_org;
    insert into public.professional_verifications (candidate_id, status, channel, tier, weight, verifier_email, verifier_name, credit_amount, comments)
    select p_candidate, 'approved', 'partner', 3, 40, 'partner:' || p_org, v_name, 0, 'Confirmed placement via ' || v_name
    where not exists (select 1 from public.professional_verifications where candidate_id = p_candidate and channel = 'partner' and verifier_email = 'partner:' || p_org);
  end if;
  return v_id;
end $$;
revoke all on function public.issue_partner_credential_member(bigint, uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.issue_partner_credential_member(bigint, uuid, text, text, text, text, uuid) to service_role;
