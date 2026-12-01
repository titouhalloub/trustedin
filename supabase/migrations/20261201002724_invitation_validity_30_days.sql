-- Applied to the live project on 2026-12-01.
-- Employers answer at their own pace: invitations now last 30 days.
alter table public.professional_verification_invitations
  alter column expires_at set default (now() + interval '30 days');

-- Extend invitations that are still waiting for an answer.
update public.professional_verification_invitations
   set expires_at = created_at + interval '30 days'
 where accepted_at is null
   and declined_at is null
   and expires_at > now()
   and expires_at < created_at + interval '30 days';
