-- Applied to the live project on 2026-11-30.
-- Profiles are created by the on_auth_user_created trigger, so API users do not
-- need to insert rows. Without this, an account lacking a profile row could
-- create one with role = 'admin'.
revoke insert on public.profiles from anon, authenticated;
