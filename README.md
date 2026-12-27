# TrustedIn

A professional network where profiles carry evidence. Members confirm their identity and experience, get a Trust Score from 0 to 1000, find jobs, message each other and build small web apps called Papos. Recruiters and organizations search, shortlist and verify candidates.

## Built with

- Next.js 15 (Pages Router), React 19, TypeScript, Tailwind CSS
- Supabase: Postgres with row level security, sign-in, storage and live updates
- Vercel: hosting and scheduled jobs
- Didit (identity checks), Resend (email), v0 (Papos), Apollo (look-ups), Wise links and Stripe (payments)

## Run it on your computer

You need Node.js 22 or 24 and a Supabase project.

```
npm ci
cp .env.example .env.local
npm run dev
```

Only the three Supabase values are needed to start. Each other service switches itself off, with a clear message, until its keys are set.

## Database

The SQL files in `supabase/migrations` are applied in name order. The first tables of the project were created by hand and are not in this folder, so an empty database cannot be built from it yet. To record them, someone with access to the live project should run this once and commit the result:

```
npx supabase db dump --linked --schema public -f supabase/schema.sql
```

Apply new migrations before you deploy the app version that uses them.

## Scheduled jobs

`vercel.json` lists them. Every job refuses to run without `CRON_SECRET`.

| Job | What it does |
| --- | --- |
| `/api/admin/scoring-agent` | Suggests changes to the score weights, for an admin to approve |
| `/api/cron/sync-external-jobs` | Imports jobs from other job boards |
| `/api/cron/refresh-scores` | Recalculates old Trust Scores in small groups |
| `/api/cron/notification-digest` | Sends the daily email summary to members who turned it on |

## Checks

```
npm run type-check
npm run lint
npm test
npm run build
```

## Where things are

| Folder | Contents |
| --- | --- |
| `pages` | Pages, and the server routes in `pages/api` |
| `components` | Interface parts; the basic ones are in `components/ui` |
| `lib` | Shared logic: access rules, scoring, email, limits |
| `styles` | Design tokens, fonts and global styles |
| `supabase/migrations` | Database changes |

## Rules worth knowing

- `lib/routes.ts` decides which pages open without an account.
- Server routes check the member with `requireUser`, `requireAdmin` or `requireRecruiter`.
- Credits are spent only through the database functions, so two requests at once cannot spend the same credit.
- Paid plans are switched on by an admin on `/admin/subscriptions` after the payment arrives.
