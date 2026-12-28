<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="Trustedin" height="56">
</picture>

### The evidence-based employment platform

Verified identity, proven skills, explainable matching and accountable hiring decisions, in one system.

[![Validation](https://github.com/titouhalloub/trustedin/actions/workflows/sft-dev.yml/badge.svg?branch=main)](https://github.com/titouhalloub/trustedin/actions/workflows/sft-dev.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black)
![React 19](https://img.shields.io/badge/React-19-149eca)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178c6)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e)
![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933)

[Overview](#executive-overview) ·
[Capabilities](#capabilities) ·
[Architecture](#architecture) ·
[Methodology](#scoring-and-matching-methodology) ·
[Security](#security-and-privacy) ·
[Getting started](#getting-started) ·
[Operations](#operations) ·
[Documentation](#documentation)

</div>

---

## Executive overview

Most hiring systems rank people on what they say about themselves. Trustedin ranks on what can be shown. Each skill level is calculated from recorded evidence, each match comes with its reasons, and each hiring decision on a job with a skill list is made by a named person who writes down why.

| Audience | What Trustedin gives them |
| --- | --- |
| **Professionals** | A verified identity, a skill passport backed by evidence, suggested jobs and learning, and the right to ask for a second look at a decision |
| **Recruiters** | Skill-based matching, tests, structured interviews, a hiring board and a written record of each decision |
| **Organizations** | Skill gaps, training needs, workforce plans, pay ranges and fairness reports |
| **Training and certification partners** | A way to issue credentials that count as evidence |
| **Administrators** | Control over score weights, partners, skills, translations, appeals and subscriptions |

### Design principles

1. **Evidence before claims.** A person's own statement carries one tenth of the weight of a supervised test.
2. **Uncertainty is shown.** Fit is a range. Missing evidence widens the range instead of silently lowering the score.
3. **People decide.** AI drafts text and suggests settings. It never scores, ranks or rejects a person.
4. **Every number can be explained.** Formulas are pure functions, and each match run keeps the requirements and model version it used.
5. **Consent is enforced by the system.** Candidates choose to be found, employees choose to share skills for training, and both can withdraw.

## Capabilities

| Domain | Included |
| --- | --- |
| **Identity and trust** | Document identity checks, employment confirmation by managers and colleagues, partner credentials, Trust Score from 0 to 1,000, shareable trust reports |
| **Skills intelligence** | Shared skill catalogue with multilingual names, ESCO import, five skill levels, evidence log, similar skills |
| **Matching** | Explainable fit ranges, must-have skills, fixed job rules, two-way fit between candidate and job, open checks that show what to verify next |
| **Evaluation** | Timed tests, work samples, supervised sessions, structured interviews with independent scoring, recorded decisions |
| **Fairness and recourse** | Appeals answered by a different person, fairness reports that leave out small groups |
| **Recommendations** | Jobs, next best skills, career moves and learning, each with a reason and limits on repeated employers |
| **Learning and training needs** | Personal learning plans, training needs reviews, priority by impact, training return |
| **Workforce planning** | Role profiles, headcount plans with expected leavers, a choice to train, move, hire or contract, pay ranges |
| **Network** | Feed, connections, messages, recommendations, jobs, safety reports and blocking |
| **Papos** | Small web apps that members build with AI and publish on their profile |
| **Languages** | 228 selectable languages with right-to-left support. English, French and Arabic are written by hand; the others are machine translated and labelled as such |

## Architecture

### System context

```mermaid
flowchart TB
  U["Members · Recruiters · Organizations · Administrators"]

  subgraph Vercel
    W["Next.js application<br/>pages and components"]
    API["Server routes<br/>access checks, limits, validation"]
    J["Scheduled jobs"]
    E["Calculation engine<br/>pure functions"]
  end

  SB[("Supabase<br/>Postgres with row level security, sign-in,<br/>file storage, live updates")]
  X["External services<br/>Didit · Resend · AI provider · v0<br/>Apollo · Stripe"]

  U --> W
  W --> API
  J --> API
  API --> E
  W -->|"sign-in, live updates,<br/>member's own rights"| SB
  API -->|"service rights"| SB
  API --> X
```

| External service | Used for |
| --- | --- |
| Didit | Identity checks |
| Resend | Invitations and email summaries |
| AI provider (OpenRouter, OpenAI, Anthropic or compatible) | Drafts, translation, recruiter assistant, scoring proposals |
| v0 | Building Papos |
| Apollo | Recruiter look-ups |
| Stripe | Card checkout |

### From evidence to decision

```mermaid
flowchart LR
  EV["Evidence<br/>tests, work, partners,<br/>interviews, claims"] --> SK["Skill state<br/>level and confidence"]
  SK --> FIT["Fit range<br/>with reasons"]
  JOB["Job requirements"] --> FIT
  FIT --> CHK["Open checks"]
  CHK --> EVAL["Tests and interviews"]
  EVAL --> EV
  FIT --> DEC["Decision by a person<br/>with a written reason"]
  EVAL --> DEC
  DEC --> APP["Appeal answered<br/>by someone else"]
  SK --> TNA["Training needs"]
  TNA --> LRN["Learning plan"]
  LRN --> EVAL
```

### Architecture decisions

| Decision | Reason |
| --- | --- |
| Formulas live in one file, [`lib/platform/engine.ts`](lib/platform/engine.ts), without database or network access | The same input always gives the same result, so every score can be tested and rebuilt |
| Critical rules are also enforced in Postgres | A mistake in a route cannot skip a required decision or spend a credit twice |
| Changes that affect scores are written as events | Recalculation can be retried and does not slow the user down |
| Optional services switch themselves off | A missing key disables one feature with a clear message; the rest keeps working |
| One AI interface for all providers, [`lib/llm.ts`](lib/llm.ts) | The provider or model can change through settings alone |

### Technology

| Layer | Technology |
| --- | --- |
| Interface | Next.js 15 (Pages Router), React 19, TypeScript, Tailwind CSS, Radix UI, Recharts |
| Server | Next.js server routes on Vercel |
| Data | Supabase: Postgres with row level security, sign-in, storage, live updates |
| Quality | Jest, ESLint, TypeScript, GitHub Actions |

## Scoring and matching methodology

Trust Score and skill fit answer different questions and are kept apart. Trust Score describes how well a profile is verified. Fit describes how well proven skills cover a job. **Trust Score, name and photo do not change the matching order.**

### Evidence weights

| Evidence | Weight | Evidence | Weight |
| --- | ---: | --- | ---: |
| Supervised test | 1.00 | Unsupervised test | 0.50 |
| Work sample | 0.90 | Certificate or portfolio | 0.40 |
| Approved partner | 0.80 | Endorsement | 0.15 |
| Structured interview | 0.70 | Own statement | 0.10 |
| Manager confirmation | 0.60 | | |

Endorsements, own statements and evidence from unapproved organizations each have a total limit, so repeating a weak claim adds nothing.

### Core formulas

```
weight       =  strength × 0.5 ^ (age in months ÷ half-life)      half-life: 36 months unless set otherwise
level        =  Σ (weight × level) ÷ Σ weight
confidence   =  Σ weight ÷ (Σ weight + 0.5)

skill low    =  confidence × min(1, level ÷ required level)
skill high   =  skill low + (1 − confidence)

fit          =  80% skills, weighted by importance  +  20% related experience
two-way fit  =  √ (job fit × candidate fit)
```

**Governance:** administrators approve changes to score weights. The scoring agent sees only totals, can only propose, and cannot publish. The updated Trust Score is calculated beside the current one until an administrator switches.

## Security and privacy

| Control | How it works |
| --- | --- |
| **Access** | Server routes check the caller with `requireUser`, `requireAdmin` or `requireRecruiter`; organization roles are checked again for each job |
| **Data isolation** | Row level security in Postgres; the service key stays on the server |
| **Decision integrity** | On a job with a skill list, the database refuses an offer, hire or rejection without a recorded decision |
| **Independent review** | Someone who made a decision, moved the candidate or issued the evidence cannot answer the appeal |
| **Webhooks** | Didit and Stripe messages are accepted only with a valid signature |
| **Scheduled jobs** | Every job refuses to run without `CRON_SECRET` |
| **Outbound requests** | Links given by users cannot reach private or internal addresses ([`lib/safeFetch.ts`](lib/safeFetch.ts)) |
| **Abuse limits** | Costly actions are limited per member, and credits are spent through atomic database functions |
| **Stored tokens** | GitHub tokens are encrypted when `ENCRYPTION_KEY` is set |
| **Browser protection** | HSTS, framing limits, content type protection, referrer and permission policies |

**Privacy.** Members can download their data as JSON, choose whether recruiters can find them, and withdraw consent. Skills shared by an employee for training may not be used for dismissal or pay. Translation sends only page texts, shared role names and starter skill names to the AI provider, never member data.

**Known limits.** Messages are not end-to-end encrypted. An encrypted chat trial exists behind `NEXT_PUBLIC_E2EE_MESSAGING` and must stay off until its review is complete. The content security policy does not restrict scripts yet.

**Compliance.** The platform includes controls that support fair and explainable hiring. It holds no certification, and its use in each country needs a legal review before launch.

### Reporting a vulnerability

Please do not open a public issue. Write to [contact@digitaltrendz.net](mailto:contact@digitaltrendz.net) with the steps to reproduce it and its impact, without including personal data.

## Getting started

### Requirements

- Node.js 22 or later
- A Supabase project
- Access to the project's existing database structure (see [Database](#database))

### Installation

```bash
git clone https://github.com/titouhalloub/trustedin.git
cd trustedin
npm ci
cp .env.example .env.local
npm run dev
```

The application opens at `http://localhost:3000`.

### Configuration

[`.env.example`](.env.example) lists every setting. Only the first row is needed to start.

| Group | Variables | Enables |
| --- | --- | --- |
| **Core** (required) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Database, sign-in, storage |
| **Site** | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_APP_URL` | Correct links in emails and sharing |
| **Operations** | `CRON_SECRET`, `ENCRYPTION_KEY`, `SUPER_ADMIN_EMAIL`, `CONTACT_EMAIL` | Scheduled jobs, token encryption, administration |
| **Identity** | `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`, `DIDIT_WEBHOOK_SECRET` | Identity checks |
| **Email** | `RESEND_API_KEY`, `TRUSTEDIN_FROM_EMAIL` | Invitations and summaries |
| **AI** | One of `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `LLM_BASE_URL` with `LLM_API_KEY` | Translation, skill drafts, recruiter assistant, scoring agent |
| **Accounts** | `NEXT_PUBLIC_GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | GitHub and LinkedIn links |
| **Payments** | `STRIPE_*`, `NEXT_PUBLIC_STRIPE_*` | Card checkout |
| **Other** | `V0_API_KEY`, `APOLLO_API_KEY`, `USAJOBS_*` | Papos, look-ups, job import |

> [!CAUTION]
> `SUPABASE_SERVICE_ROLE_KEY` bypasses row level security. Never give it, or any other secret, a `NEXT_PUBLIC_` name.

### Database

Files in [`supabase/migrations`](supabase/migrations) are applied in name order.

> [!IMPORTANT]
> The project's first tables were created by hand and are not in this folder, so an empty database cannot be built from it yet. Someone with access to the live project should record them once and commit the result:
>
> ```bash
> npx supabase db dump --linked --schema public -f supabase/schema.sql
> ```

## Quality assurance

| Command | Checks |
| --- | --- |
| `npm run type-check` | Types |
| `npm run lint` | Code rules |
| `npm test` | Unit tests |
| `npm run build` | Production build |
| `npm run sft-dev` | All four, as run by GitHub Actions |

GitHub Actions runs the full set on every pull request to `main` and every push to it.

## Operations

### Release procedure

1. Back up the database.
2. Apply new migrations in name order.
3. Deploy the application straight after.
4. Check sign-in, a job application, the hiring board and the scheduled jobs.

The employment platform release changes the database and the application together. Follow [`docs/PLATFORM.md`](docs/PLATFORM.md) for it.

### Scheduled jobs

Times are in UTC and set in [`vercel.json`](vercel.json).

| Job | Schedule | Purpose |
| --- | --- | --- |
| `/api/cron/refresh-scores` | Daily, 03:41 | Recalculates outdated Trust Scores in groups |
| `/api/cron/process-events` | Daily, 04:53 | Finishes platform updates that were not completed at once |
| `/api/cron/sync-external-jobs` | Daily, 05:17 | Imports jobs from other job boards |
| `/api/cron/notification-digest` | Daily, 07:23 | Emails a summary to members who turned it on |
| `/api/admin/scoring-agent` | Mondays, 06:00 | Proposes score changes for an administrator to approve |

### Skill catalogue

```bash
node scripts/import-esco.mjs <folder>            # shows what would change
node scripts/import-esco.mjs <folder> --write    # saves it
```

### Subscriptions

An administrator switches paid plans on at `/admin/subscriptions` after the payment arrives.

## Repository structure

```
trustedin/
├── pages/                 Pages
│   └── api/               Server routes; the employment platform is in api/v1
├── components/            Interface parts; basic ones are in components/ui
├── lib/                   Access rules, scoring, email, limits
│   └── platform/          Calculation engine, languages, shared server code
├── supabase/migrations/   Database changes, in order
├── scripts/               Skill import and checks
├── styles/                Design tokens, fonts and global styles
├── docs/                  Technical documentation
└── .github/workflows/     Automated checks
```

The `kafka`, `neo4j`, `redis`, `sentry` and `doppler` folders hold early planning notes. The application does not use those services.

## Documentation

| Document | Contents |
| --- | --- |
| [Employment platform](docs/PLATFORM.md) | Release steps, rules, languages, open points |
| [Upgrade notes](docs/UPGRADE_NOTES.md) | Settings and steps from the previous release |
| [External job sources](docs/external-job-sources.md) | Imported job boards |
| [Messaging architecture](docs/TRUSTEDIN_PRIVATE_MESSAGING_ARCHITECTURE.md) | Plan for private messaging |
| [Messaging threat model](docs/PRIVATE_MESSAGING_THREAT_MODEL.md) | Risks and protections, first draft |

## Contributing

1. Branch from `main`. Do not commit to it directly.
2. Keep formulas in `lib/platform/engine.ts` and add a test for every change to them.
3. Add a new migration for each database change. Never edit one that has been applied.
4. Check the caller in every server route, and give every new table row level security.
5. Run `npm run sft-dev`, then open a pull request that lists migrations, new settings and changed behaviour.

## Ownership and licence

Trustedin is a [Digital Trendz](https://www.digitaltrendz.net) product. This repository has no open-source licence: being able to read the code does not give permission to use, copy or distribute it.

Contact: [contact@digitaltrendz.net](mailto:contact@digitaltrendz.net)
