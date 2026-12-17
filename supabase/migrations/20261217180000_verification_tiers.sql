-- Verification tiers (phase 1): email verifiers confirm without an account.
-- tier 1 = email link (weight 10, 2 credits); tiers 2/3 (in-app) arrive in phase 2.
alter table public.professional_verifications alter column verifier_id drop not null;
alter table public.professional_verifications
  add column if not exists channel text not null default 'email' check (channel in ('email','in_app')),
  add column if not exists tier int not null default 1 check (tier between 1 and 3),
  add column if not exists weight int not null default 10,
  add column if not exists verifier_email text,
  add column if not exists verifier_name text,
  add column if not exists verifier_title text,
  add column if not exists credit_amount int not null default 0,
  add column if not exists credit_paid_at timestamptz,
  add column if not exists claimed_at timestamptz;
create index if not exists professional_verifications_verifier_email_idx
  on public.professional_verifications (lower(verifier_email)) where verifier_email is not null;

-- Respond to an emailed invitation. p_verifier_id is set only when the responder is signed in with the invited email.
create or replace function public.respond_professional_verification(
  p_token_hash text, p_decision text, p_verifier_id uuid, p_name text, p_title text)
returns jsonb language plpgsql set search_path = public as $$
declare inv public.professional_verification_invitations%rowtype; vid uuid; credit int := 2; dup boolean;
begin
  if p_decision not in ('approve','decline') then raise exception 'INVALID_DECISION'; end if;
  select * into inv from public.professional_verification_invitations where token_hash = p_token_hash for update;
  if not found then raise exception 'INVITATION_NOT_FOUND'; end if;
  if inv.expires_at <= now() then raise exception 'INVITATION_EXPIRED'; end if;
  if inv.accepted_at is not null or inv.declined_at is not null then raise exception 'INVITATION_ALREADY_USED'; end if;
  if p_verifier_id = inv.candidate_id
     or exists (select 1 from auth.users u where u.id = inv.candidate_id and lower(u.email) = lower(inv.email)) then
    raise exception 'SELF_VERIFICATION';
  end if;
  if p_decision = 'decline' then
    update public.professional_verification_invitations set declined_at = now(), verifier_id = p_verifier_id where id = inv.id;
    return jsonb_build_object('decision','decline');
  end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'NAME_REQUIRED'; end if;
  select exists (select 1 from public.professional_verifications v
    where v.candidate_id = inv.candidate_id and v.related_entity_id = inv.related_entity_id
      and lower(v.verifier_email) = lower(inv.email) and v.status = 'approved') into dup;
  if dup then credit := 0; end if;
  insert into public.professional_verifications (candidate_id, verifier_id, related_entity_id, status, channel, tier, weight,
      verifier_email, verifier_name, verifier_title, credit_amount)
  values (inv.candidate_id, p_verifier_id, inv.related_entity_id, 'approved', 'email', 1, 10,
      lower(inv.email), trim(p_name), nullif(trim(coalesce(p_title,'')),''), credit)
  returning id into vid;
  update public.professional_verification_invitations set accepted_at = now(), verifier_id = p_verifier_id where id = inv.id;
  if p_verifier_id is not null and credit > 0 then
    perform public.handle_credit_transaction(p_verifier_id, credit, 'verification_reward');
    update public.professional_verifications set credit_paid_at = now() where id = vid;
  end if;
  return jsonb_build_object('decision','approve','verification_id',vid,'credit',credit,'credit_paid',p_verifier_id is not null and credit > 0);
end; $$;

-- A verifier who signs up later (confirmed email) takes ownership of past confirmations and gets pending credits.
create or replace function public.claim_email_verifications(p_user uuid, p_email text)
returns jsonb language plpgsql set search_path = public as $$
declare n int; owed int;
begin
  with c as (
    update public.professional_verifications
       set verifier_id = p_user, claimed_at = now()
     where verifier_id is null and lower(verifier_email) = lower(p_email) and candidate_id <> p_user
     returning credit_amount, credit_paid_at)
  select count(*), coalesce(sum(credit_amount) filter (where credit_paid_at is null), 0) into n, owed from c;
  if owed > 0 then
    perform public.handle_credit_transaction(p_user, owed, 'verification_reward');
    update public.professional_verifications set credit_paid_at = now()
     where verifier_id = p_user and credit_paid_at is null and credit_amount > 0;
  end if;
  return jsonb_build_object('claimed', n, 'credits', owed);
end; $$;

revoke all on function public.respond_professional_verification(text,text,uuid,text,text) from public, anon, authenticated;
revoke all on function public.claim_email_verifications(uuid,text) from public, anon, authenticated;
grant execute on function public.respond_professional_verification(text,text,uuid,text,text) to service_role;
grant execute on function public.claim_email_verifications(uuid,text) to service_role;

-- employer_confirmations now sums tier weights (10/25/40) per distinct verifier, in units of 40
-- (so the existing "w 40 per confirmation" config gives 10 / 25 / 40 points). No scoring config change needed.
do $p$
declare d text; n text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'score_signal' and p.prokind = 'f';
  n := regexp_replace(d,
    'select count\(distinct verifier_id\) into v from public\.professional_verifications\s+where candidate_id = p_user and status = ''approved'' and verifier_id <> p_user;',
    'select coalesce(sum(w), 0) / 40.0 into v from (select max(weight) w from public.professional_verifications where candidate_id = p_user and status = ''approved'' and verifier_id is distinct from p_user group by coalesce(verifier_id::text, lower(verifier_email))) q;');
  if n = d then raise exception 'score_signal patch did not apply'; end if;
  execute n;
end $p$;
