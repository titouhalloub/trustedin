# Employment platform: skills, matching, evaluation, training and planning

Built on `feat/employment-platform`. The formulas are in `lib/platform/engine.ts`, the access rules and data in the `20261228…` migrations, the routes in `pages/api/v1`, the texts in `lib/platform/i18n.ts`.

## Release

1. Take a database backup.
2. Run the migrations in this order, then deploy the app straight after. The hiring board and the application rules changed on both sides, so do not leave a long gap.
   - `20261228010000_search_and_pipeline_repair.sql`
   - `20261228020000_skills_and_evidence.sql`
   - `20261228030000_matching_and_evaluation.sql`
   - `20261228040000_training_and_workforce.sql`
   - `20261228050000_starter_skills.sql`
   - `20261228060000_platform_backfill.sql`
   - `20261228070000_all_languages.sql`
   - `20261228080000_tighter_rules.sql`
3. `CRON_SECRET` must be set. Work is done right after each change, and `/api/cron/process-events` picks up what is left once a day. On a paid Vercel plan, run it every 10 minutes (`vercel.json`).
4. Optional: import the full ESCO list with `node scripts/import-esco.mjs <folder>`, then add `--write`.

Until the migrations have run, the new pages say "This part is not switched on yet" and the rest of the app works as before.

## Languages

- A member can pick any of the 228 languages in `lib/platform/languages.ts`. One more line there adds another. Skill names, tests, questions, courses, search and right-to-left layout follow.
- English is in the pages. French and Arabic were written by hand (`lib/platform/i18n.ts`).
- Any other language is translated by the AI provider the first time someone picks it, and stored in `ui_texts` for everyone. This needs an AI key (see `lib/llm.ts`); without one the pages stay in English and say so.
- Machine translations are marked as such on the page. An admin reads and corrects them in Admin > Platform control > Languages.
- Only page texts, shared role names and starter skill names are sent to the AI provider. Nothing about a member is.
- The older pages (feed, profile, messages, papos, public pages) are still in English only, apart from the menus.

## Rules the software keeps

- The AI only drafts a list of skills from a job advert. It never scores, ranks or rejects anyone.
- Fit is a range. Missing proof makes it wider, not lower in the middle. Trust Score, photo and name do not change the order.
- An employer sees people who applied, or who agreed to be found. Agreement can be taken back and works at once.
- An offer, a hire or a rejection on a job with a skill list needs a person and a written reason. The database refuses it otherwise.
- An offer needs proof for every must-have skill.
- Interviewers score alone before they see other scores, and talk about large differences. Once the result is saved, no more scores are taken.
- One decision covers one stage change. Nobody moves their own application.
- People who can open a test's answers cannot take it. The same skill can be tested again after 30 days, and the newest result replaces the older one. A test counts as supervised only when a named person confirms they were there.
- Repeating a weak claim adds nothing: own claims, endorsements and proof from unapproved organizations each have a limit.
- Fairness totals are rounded and renewed once a month.
- Anyone can ask for a second look. Another person answers within 10 working days.
- An employer uses an employee's skills for training only when that person agreed. It may not be used for dismissal or pay.
- Finishing a course proves nothing. A new test or check does.
- Fairness, pay and market numbers are left out when the group is too small.
- The new Trust Score is calculated beside today's score. An admin decides when to switch, in Admin > Trust Score.

## What still needs people and real data

| Before relying on it | How |
|---|---|
| Skill names in French and Arabic are found | Collect 200 real searches and run `node scripts/check-skill-names.mjs pairs.csv`. The 30 sample pairs are only a start. |
| At least 90% of proof is on known skills | Admin > Platform control shows the share. Import ESCO and join new skills. |
| Tests measure what they should | Compare test levels with how people do at work after 90 days. |
| One real hire and one real training review | Go through both from start to end with a pilot customer. |
| Privacy, automated decisions and employment law | A lawyer checks each country before launch, including the consent texts and how long data is kept. |
| Texts in each language you promote | A native speaker reads the pages, first the ones about consent and decisions. |

Left out on purpose: a link to performance reviews. It needs a legal basis and a works council or employee agreement first.
