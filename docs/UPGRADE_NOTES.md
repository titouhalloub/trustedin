# Notes for releasing `feat/production-hardening`

## Before deploying the app

1. Take a database backup.
2. Run these migrations in order:
   - `20261227010000_credit_charges_and_rate_limits.sql`
   - `20261227020000_search_and_scoring_fixes.sql`
   - `20261227030000_safety_and_account.sql`
3. Set the environment variables below.

If the app is deployed first, it still starts, but Live App Papos answer "unavailable", reporting and blocking do not work, and request limits use a weaker fallback until the migrations have run.

| Variable | Why |
|---|---|
| `CRON_SECRET` | Every scheduled job in `vercel.json` needs it: score refresh, digest email, job import, scoring agent. |
| `ENCRYPTION_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`). Protects stored GitHub tokens. |
| `DIDIT_API_KEY`, `DIDIT_WEBHOOK_SECRET` | Identity checks. |
| `DIDIT_WORKFLOW_ID` | Optional. The current workflow is the default. |
| `APOLLO_API_KEY` | Recruiter look-ups. The example file used to say `NEXT_PUBLIC_APOLLO_API_KEY`, which the code never read. If that name is set in Vercel, remove it. |
| `CONTACT_EMAIL` | Optional. Receives the contact page and account deletion requests. |

`NEXT_PUBLIC_SUPER_ADMIN_EMAIL` and `NEXT_PUBLIC_STRIPE_PUBLIC_KEY` are not used by the code and can be removed.

## After deploying

- Expire invitation links that were sent before this release, then resend the ones that are still needed:
  `update professional_verification_invitations set expires_at = now() where expires_at > now();`
- Members who connected GitHub earlier should disconnect and connect again, so the app gets the smaller permission.
- Papos that were being built during the release have no charge record. If one fails, return its 5 credits by hand.
- Check the row policy on `posts`. The app now respects "connections only", but the policy itself is not in this repository.
- Check that every trial in `subscriptions` has an end date. A trial without one no longer gives access.

## Changes members and recruiters will notice

- The interface follows the new design system, in light and dark mode and on phones.
- The experience filter in candidate search leaves out people who have not filled in their years of experience.
- Applicants open on a board where the recruiter can change each status.
- Members can report content, block people, download their data and ask for their account to be deleted. Deletion requests appear in Admin > Reports and are handled by a person.
- A Live App Papo has its own "being built" page, so closing the tab no longer loses it.

## Still open

- Decide whether a confirmation sent from a free mailbox (Gmail, Outlook) should count less than one from a company address. Today someone could still confirm their own work from a second mailbox.
- The privacy and terms pages are drafts and need a legal review.
- Two-step sign-in for admins, and a content security policy for scripts and images.
- `@supabase/auth-helpers-*` is deprecated. Moving to `@supabase/ssr` should be its own change.
- Two low advisories remain in the text editor (`quill`). There is no fixed version yet.
- Stripe products and prices are not set up. The plans page still uses the Wise payment links.
- Starting a chat costs 1 credit even if the conversation exists, and the credit is not returned if opening it fails.
- Jest needs Node 22, as in CI. It fails on Node 25.

## Files nothing uses any more (not deleted)

`components/`: `AdminAuthForm`, `AdminDashboard`, `DocumentUpload`, `EditProfileDialog`, `EnrichForm`, `LinkedInPostCreator`, `PapoContentRenderer`, `PapoFeed`, `ProfileNavigation`, `ProfileSidebar`, `PublicProfileHeader`, `ShareTrustScoreDialog`, `TrustScore`, `TrustScoreCard`, `admin/index`, `messaging/SignUp`, `recruiter/CandidateSearch`, `recruiter/ViewApplicantsModal`, `ui/PostFeed`, `ui/popover`, `ui/tooltip`

Other: `contexts/AuthContext.tsx`, `lib/linkedin.ts`, `lib/supabaseClient.ts`, `generate_sql.mjs`, `pages/test/github-data.tsx`, `pages/recruiter/test.txt`, `README-APPLY-THIS-PATCH.md`

## What was tested

Type check, lint, 68 unit tests, a production build, the three migrations on a local PostgreSQL copy, and most screens in a browser with made-up data. Not tested: the live database, real payments, real emails, Didit, GitHub, v0 and Apollo.
