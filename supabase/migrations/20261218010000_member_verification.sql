-- Verification tiers phase 2: members verify members in-app.
-- tier 3 = verified member (40 pts, 6 credits); tier 2 = unverified member (25, 4); account < 7 days old = tier 1 (10, 2).
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  verifier_id uuid not null references public.profiles(id) on delete cascade,
  related_entity_id uuid not null,
  entity_type text not null check (entity_type in ('experience','education')),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  comment text,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (candidate_id <> verifier_id)
);
create unique index if not exists verification_requests_one_pending
  on public.verification_requests (candidate_id, verifier_id, related_entity_id) where status = 'pending';
create index if not exists verification_requests_verifier_idx on public.verification_requests (verifier_id, status, created_at desc);
alter table public.verification_requests enable row level security;
revoke all on public.verification_requests from anon, authenticated;
grant select on public.verification_requests to authenticated;
grant all on public.verification_requests to service_role;
drop policy if exists verification_requests_party_read on public.verification_requests;
create policy verification_requests_party_read on public.verification_requests for select to authenticated
  using (candidate_id = auth.uid() or verifier_id = auth.uid());

create or replace function public.search_verifier_members(p_query text)
returns table(id uuid, full_name text, username text, avatar_url text, headline text, verification_level text, location text)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if length(trim(coalesce(p_query,''))) < 2 then return; end if;
  return query
  select p.id, p.full_name, p.username, p.avatar_url, p.headline, p.verification_level, p.location
  from public.profiles p
  where p.id <> auth.uid() and coalesce(p.role,'') <> 'admin'
    and (p.full_name ilike '%'||trim(p_query)||'%' or p.username ilike '%'||trim(p_query)||'%')
  order by (p.verification_level = 'verified') desc, p.full_name
  limit 8;
end; $$;

create or replace function public.request_member_verification(p_verifier uuid, p_entity uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare me uuid := auth.uid(); etype text; rid uuid;
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_verifier = me then raise exception 'SELF_VERIFICATION'; end if;
  if not exists (select 1 from public.profiles where id = p_verifier) then raise exception 'VERIFIER_NOT_FOUND'; end if;
  if exists (select 1 from public.experiences where id = p_entity and user_id = me) then etype := 'experience';
  elsif exists (select 1 from public.education where id = p_entity and user_id = me) then etype := 'education';
  else raise exception 'ENTRY_NOT_FOUND'; end if;
  if (select count(*) from public.verification_requests where candidate_id = me and status = 'pending') >= 20 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  if exists (select 1 from public.professional_verifications where candidate_id = me and verifier_id = p_verifier
             and related_entity_id = p_entity and status = 'approved') then raise exception 'ALREADY_VERIFIED'; end if;
  if exists (select 1 from public.verification_requests where candidate_id = me and verifier_id = p_verifier
             and related_entity_id = p_entity and status = 'pending') then raise exception 'REQUEST_ALREADY_PENDING'; end if;
  insert into public.verification_requests (candidate_id, verifier_id, related_entity_id, entity_type)
  values (me, p_verifier, p_entity, etype) returning id into rid;
  return rid;
end; $$;

create or replace function public.my_incoming_verification_requests()
returns table(id uuid, created_at timestamptz, candidate_id uuid, candidate_name text, candidate_username text,
  candidate_avatar text, claim_type text, claim_title text, claim_org text, claim_details text)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return query
  select r.id, r.created_at, r.candidate_id, c.full_name, c.username, c.avatar_url,
    case r.entity_type when 'experience' then 'Professional experience' else 'Education' end,
    coalesce(e.title, d.degree), coalesce(e.company, d.school),
    case when r.entity_type = 'experience'
      then extract(year from e.start_date)::int || ' - ' || coalesce(extract(year from e.end_date)::int::text, 'Present')
      else d.field_of_study end
  from public.verification_requests r
  join public.profiles c on c.id = r.candidate_id
  left join public.experiences e on e.id = r.related_entity_id and r.entity_type = 'experience'
  left join public.education d on d.id = r.related_entity_id and r.entity_type = 'education'
  where r.verifier_id = auth.uid() and r.status = 'pending'
  order by r.created_at desc;
end; $$;

create or replace function public.respond_member_verification(p_request uuid, p_decision text, p_comment text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare me uuid := auth.uid(); r public.verification_requests%rowtype; lvl text; age interval;
  v_tier int; v_weight int; v_credit int; mutual boolean; dup boolean; paid_today int; vname text;
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_decision not in ('approve','decline') then raise exception 'INVALID_DECISION'; end if;
  select * into r from public.verification_requests where id = p_request and verifier_id = me for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if r.status <> 'pending' then raise exception 'REQUEST_ALREADY_ANSWERED'; end if;
  if p_decision = 'decline' then
    update public.verification_requests set status = 'declined', responded_at = now(), comment = left(p_comment, 500) where id = r.id;
    return jsonb_build_object('decision','decline');
  end if;
  select verification_level, full_name into lvl, vname from public.profiles where id = me;
  select now() - created_at into age from auth.users where id = me;
  if age < interval '7 days' then v_tier := 1; elsif lvl = 'verified' then v_tier := 3; else v_tier := 2; end if;
  v_weight := case v_tier when 3 then 40 when 2 then 25 else 10 end;
  v_credit := case v_tier when 3 then 6 when 2 then 4 else 2 end;
  select exists (select 1 from public.professional_verifications where candidate_id = me and verifier_id = r.candidate_id and status = 'approved') into mutual;
  if mutual then v_weight := v_weight / 2; v_credit := v_credit / 2; end if;
  select exists (select 1 from public.professional_verifications where candidate_id = r.candidate_id and verifier_id = me
                 and related_entity_id = r.related_entity_id and status = 'approved') into dup;
  select count(*) into paid_today from public.professional_verifications
   where verifier_id = me and channel = 'in_app' and credit_amount > 0 and created_at > now() - interval '24 hours';
  if dup or paid_today >= 10 then v_credit := 0; end if;
  insert into public.professional_verifications (candidate_id, verifier_id, related_entity_id, status, comments, channel, tier, weight,
      verifier_name, credit_amount, credit_paid_at)
  values (r.candidate_id, me, r.related_entity_id, 'approved', left(p_comment, 500), 'in_app', v_tier, v_weight,
      vname, v_credit, case when v_credit > 0 then now() end);
  if v_credit > 0 then perform public.handle_credit_transaction(me, v_credit, 'verification_reward'); end if;
  update public.verification_requests set status = 'approved', responded_at = now(), comment = left(p_comment, 500) where id = r.id;
  return jsonb_build_object('decision','approve','tier',v_tier,'weight',v_weight,'credit',v_credit);
end; $$;

create or replace function public.find_member_by_email(p_email text)
returns uuid language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;

revoke all on function public.search_verifier_members(text), public.request_member_verification(uuid,uuid),
  public.my_incoming_verification_requests(), public.respond_member_verification(uuid,text,text), public.find_member_by_email(text)
  from public, anon, authenticated;
grant execute on function public.search_verifier_members(text), public.request_member_verification(uuid,uuid),
  public.my_incoming_verification_requests(), public.respond_member_verification(uuid,text,text) to authenticated;
grant execute on function public.find_member_by_email(text) to service_role;
