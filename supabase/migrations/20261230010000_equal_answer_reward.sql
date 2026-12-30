-- The same reward for every answer. Until now only "yes" earned credits, which pushed people to confirm.
-- Rewards now live in one private table shared by email and in-app answers. The first answer counts, once per person and
-- profile entry, whether it was yes or no. Earlier answers are recorded there too, so they are never paid a second time.
-- professional_verifications.credit_amount and credit_paid_at are kept for history and no longer written. Can be run twice.
create table if not exists public.confirmation_rewards (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  related_entity_id uuid not null,
  verifier_id uuid references auth.users(id) on delete cascade,
  email text,
  channel text not null check (channel in ('email','in_app')),
  amount int not null default 0 check (amount >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (verifier_id is not null or email is not null)
);
create unique index if not exists confirmation_rewards_one_per_member
  on public.confirmation_rewards (candidate_id, related_entity_id, verifier_id) where verifier_id is not null;
create unique index if not exists confirmation_rewards_one_per_email
  on public.confirmation_rewards (candidate_id, related_entity_id, lower(email)) where email is not null;
create index if not exists confirmation_rewards_verifier_idx on public.confirmation_rewards (verifier_id, created_at desc);
create index if not exists confirmation_rewards_email_idx on public.confirmation_rewards (lower(email)) where paid_at is null;
-- Private: the person who asked must not see what the other person earned.
alter table public.confirmation_rewards enable row level security;
revoke all on public.confirmation_rewards from public, anon, authenticated;
grant all on public.confirmation_rewards to service_role;

insert into public.confirmation_rewards (candidate_id, related_entity_id, verifier_id, email, channel, amount, paid_at, created_at)
select candidate_id, related_entity_id, verifier_id, email, channel, amount, paid_at, created_at from (
  select candidate_id, related_entity_id, verifier_id, lower(verifier_email) as email, channel, credit_amount as amount, credit_paid_at as paid_at, created_at
    from public.professional_verifications
   where status = 'approved' and channel in ('email','in_app') and related_entity_id is not null and (verifier_id is not null or verifier_email is not null)
  union all
  select candidate_id, related_entity_id, verifier_id, lower(email), 'email', 0, null, declined_at
    from public.professional_verification_invitations where declined_at is not null
  union all
  select candidate_id, related_entity_id, verifier_id, null, 'in_app', 0, null, coalesce(responded_at, created_at)
    from public.verification_requests where status = 'declined') earlier
order by (paid_at is not null) desc, amount desc, created_at
on conflict do nothing;

-- Records the first answer and returns the reward it earned: 0 if this person already answered about this entry.
-- The unique indexes decide, so two answers sent at the same moment cannot both be paid.
create or replace function public.record_confirmation_reward(
  p_candidate uuid, p_entity uuid, p_verifier uuid, p_email text, p_channel text, p_amount int, p_pay boolean)
returns int language plpgsql set search_path = pg_catalog, public as $$
declare v_amount int;
begin
  insert into public.confirmation_rewards (candidate_id, related_entity_id, verifier_id, email, channel, amount, paid_at)
  values (p_candidate, p_entity, p_verifier, lower(p_email), p_channel, p_amount, case when p_pay and p_amount > 0 then now() end)
  on conflict do nothing returning amount into v_amount;
  if v_amount > 0 and p_pay then perform public.handle_credit_transaction(p_verifier, v_amount, 'verification_reward'); end if;
  return coalesce(v_amount, 0);
end; $$;

-- Emailed invitation. p_verifier_id is set only when the responder is signed in with the invited email.
-- Runs with its owner's rights: it compares addresses in auth.users, which service_role may not read, so every answer failed before.
create or replace function public.respond_professional_verification(
  p_token_hash text, p_decision text, p_verifier_id uuid, p_name text, p_title text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare inv public.professional_verification_invitations%rowtype; vid uuid; member uuid; credit int;
begin
  if p_decision is null or p_decision not in ('approve','decline') then raise exception 'INVALID_DECISION'; end if;
  select * into inv from public.professional_verification_invitations where token_hash = p_token_hash for update;
  if not found then raise exception 'INVITATION_NOT_FOUND'; end if;
  if inv.expires_at <= now() then raise exception 'INVITATION_EXPIRED'; end if;
  if inv.accepted_at is not null or inv.declined_at is not null then raise exception 'INVITATION_ALREADY_USED'; end if;
  if p_verifier_id = inv.candidate_id
     or exists (select 1 from auth.users u where u.id = inv.candidate_id and lower(u.email) = lower(inv.email)) then
    raise exception 'SELF_VERIFICATION';
  end if;
  if p_decision = 'approve' and length(trim(coalesce(p_name,''))) < 2 then raise exception 'NAME_REQUIRED'; end if;
  -- Both profiles are locked first and in the same order everywhere, so answers sent together wait for each other instead of failing.
  perform 1 from public.profiles where id in (inv.candidate_id, p_verifier_id) order by id for no key update;
  if p_decision = 'approve' then
    insert into public.professional_verifications (candidate_id, verifier_id, related_entity_id, status, channel, tier, weight,
        verifier_email, verifier_name, verifier_title)
    values (inv.candidate_id, p_verifier_id, inv.related_entity_id, 'approved', 'email', 1, 10,
        lower(inv.email), trim(p_name), nullif(trim(coalesce(p_title,'')),''))
    returning id into vid;
    update public.professional_verification_invitations set accepted_at = now(), verifier_id = p_verifier_id where id = inv.id;
  else
    update public.professional_verification_invitations set declined_at = now(), verifier_id = p_verifier_id where id = inv.id;
  end if;
  -- The account behind this address, even when signed out: the same person may already have answered in the app.
  member := coalesce(p_verifier_id, (select u.id from auth.users u
    where lower(u.email) = lower(inv.email) and u.email_confirmed_at is not null limit 1));
  credit := public.record_confirmation_reward(inv.candidate_id, inv.related_entity_id, member, inv.email, 'email', 2, p_verifier_id is not null);
  return jsonb_strip_nulls(jsonb_build_object('decision', p_decision, 'verification_id', vid, 'credit', credit,
    'credit_paid', p_verifier_id is not null and credit > 0));
end; $$;

-- Someone who signs in with a confirmed email gets the answers they gave by email, and the credits that were waiting for them.
create or replace function public.claim_email_verifications(p_user uuid, p_email text)
returns jsonb language plpgsql set search_path = public as $$
declare n int; n_declined int; owed int := 0; r record;
begin
  perform 1 from public.profiles
    where id = p_user or id in (
      select candidate_id from public.confirmation_rewards
       where paid_at is null and (verifier_id = p_user or (verifier_id is null and lower(email) = lower(p_email))))
    order by id for no key update;
  update public.professional_verifications set verifier_id = p_user, claimed_at = now()
   where verifier_id is null and lower(verifier_email) = lower(p_email) and candidate_id <> p_user;
  get diagnostics n = row_count;
  update public.professional_verification_invitations set verifier_id = p_user
   where declined_at is not null and verifier_id is null and lower(email) = lower(p_email) and candidate_id <> p_user;
  get diagnostics n_declined = row_count;
  for r in select id, amount from public.confirmation_rewards
            where paid_at is null and candidate_id <> p_user
              and (verifier_id = p_user or (verifier_id is null and lower(email) = lower(p_email)))
            order by id for update loop
    begin
      update public.confirmation_rewards set verifier_id = p_user, paid_at = now() where id = r.id;
      owed := owed + r.amount;
    exception when unique_violation then
      -- Already answered the same question in the app: that answer was the one rewarded.
      update public.confirmation_rewards set amount = 0, paid_at = now() where id = r.id;
    end;
  end loop;
  if owed > 0 then perform public.handle_credit_transaction(p_user, owed, 'verification_reward'); end if;
  return jsonb_build_object('claimed', n + n_declined, 'credits', owed);
end; $$;

-- Request between members, answered in the app.
create or replace function public.respond_member_verification(p_request uuid, p_decision text, p_comment text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare me uuid := auth.uid(); r public.verification_requests%rowtype; lvl text; age interval;
  v_tier int; v_weight int; v_credit int; vname text;
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_decision is null or p_decision not in ('approve','decline') then raise exception 'INVALID_DECISION'; end if;
  select * into r from public.verification_requests where id = p_request and verifier_id = me for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if r.status <> 'pending' then raise exception 'REQUEST_ALREADY_ANSWERED'; end if;

  -- Both profiles, in a fixed order. This also lets one person's answers through one at a time, so the daily limit below holds.
  perform 1 from public.profiles where id in (me, r.candidate_id) order by id for no key update;
  select verification_level, full_name into lvl, vname from public.profiles where id = me;
  select now() - created_at into age from auth.users where id = me;
  if age < interval '7 days' then v_tier := 1; elsif lvl = 'verified' then v_tier := 3; else v_tier := 2; end if;
  v_weight := case v_tier when 3 then 40 when 2 then 25 else 10 end;
  if exists (select 1 from public.professional_verifications where candidate_id = me and verifier_id = r.candidate_id and status = 'approved') then
    v_weight := v_weight / 2;
  end if;

  -- The reward never looks at the answer. Half when the other person also answered about me, so that two people gain less by answering each other.
  v_credit := case v_tier when 3 then 6 when 2 then 4 else 2 end;
  if exists (select 1 from public.confirmation_rewards where candidate_id = me and verifier_id = r.candidate_id) then
    v_credit := v_credit / 2;
  end if;
  -- At most ten paid answers a day, yes and no together.
  if (select count(*) from public.confirmation_rewards
       where verifier_id = me and channel = 'in_app' and amount > 0 and created_at > now() - interval '24 hours') >= 10 then
    v_credit := 0;
  end if;
  v_credit := public.record_confirmation_reward(r.candidate_id, r.related_entity_id, me, null, 'in_app', v_credit, true);

  update public.verification_requests
     set status = case p_decision when 'approve' then 'approved' else 'declined' end, responded_at = now(), comment = left(p_comment, 500)
   where id = r.id;
  if p_decision = 'decline' then return jsonb_build_object('decision','decline','credit',v_credit); end if;
  insert into public.professional_verifications (candidate_id, verifier_id, related_entity_id, status, comments, channel, tier, weight, verifier_name)
  values (r.candidate_id, me, r.related_entity_id, 'approved', left(p_comment, 500), 'in_app', v_tier, v_weight, vname);
  return jsonb_build_object('decision','approve','tier',v_tier,'weight',v_weight,'credit',v_credit);
end; $$;

-- Only called by the two answer functions, which run as its owner.
revoke all on function public.record_confirmation_reward(uuid,uuid,uuid,text,text,int,boolean) from public, anon, authenticated, service_role;
revoke all on function public.respond_professional_verification(text,text,uuid,text,text) from public, anon, authenticated;
revoke all on function public.claim_email_verifications(uuid,text) from public, anon, authenticated;
revoke all on function public.respond_member_verification(uuid,text,text) from public, anon, authenticated;
grant execute on function public.respond_professional_verification(text,text,uuid,text,text) to service_role;
grant execute on function public.claim_email_verifications(uuid,text) to service_role;
grant execute on function public.respond_member_verification(uuid,text,text) to authenticated;
