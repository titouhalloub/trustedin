# Proof network: release notes

Ten additions that make a proof on Trustedin worth more the more people use it. They build on the platform branch (`feat/employment-platform`) and need its migrations first.

| Addition | Where |
|---|---|
| Follow-up after hiring: 30, 90 and 180 days | `/my-proof/after-hire`, `/org/after-hire` |
| Partner desk: confirm up to 200 people at once, end dates, withdraw, requests | `/org/proof-desk` |
| Accepted without a new test, and the share of accepted proofs | `/recruiter/jobs/[id]/proofs`, `/org/after-hire` |
| Test protection: different questions per person, limits on new tries, worn-out questions rest | `/org/test-quality` |
| Question quality: too easy, too hard, unclear, wrong key, unfair in one language | `/org/test-quality` |
| Proof link that anyone can check | `/my-proof`, `/proof/[token]` |
| Employer facts page | `/employers/[id]/facts` |
| Partner results for groups | `/org/proof-desk` |
| Identity result without the document | `/my-proof`, proof links |
| Open badges | `/my-proof`, `/api/badges/key`, `/api/badges/status` |

## Before deploying

1. Take a database backup.
2. Run all `20261228…` migrations, then `20261229010000_proof_network.sql` and `20261229020000_test_protection.sql`. Each can be run twice. If `20261228080000_tighter_rules.sql` is ever run again, run `20261229010000_proof_network.sql` again after it, because both define how a partner proof is saved.
3. Set `BADGE_SIGNING_KEY` to switch badges on (see `.env.example`). Keep the key: badges signed with a lost or changed key can no longer be checked.
4. Set `NEXT_PUBLIC_SITE_URL` to the final address before the first badge is given. The address is part of every badge.
5. `vercel.json` has one more daily job, `/api/cron/proof-network`. It needs `CRON_SECRET`.

Run migrations from files with Unix line endings. The starter skills file fails with Windows line endings; `.gitattributes` now keeps all `.sql` files right.

## Changes to know about

- **Identity documents are deleted.** When an admin approves or rejects an identity document, the uploaded file is removed for good and only the result and the day are kept. A file that could not be removed at once is removed by the daily job. Documents decided before this release are not touched; removing them is a separate decision.
- A test counts as supervised only after a named person has confirmed they were there. Until then it counts for less: 0.5, or 0.4 when it has fewer than twice as many questions as it asks. An unsupervised work sample counts 0.6 at most. Results from before keep their value.
- Partner proofs people gave to themselves stop counting.
- Existing tests get the default limits: 30 days before a new try, three tries in twelve months. Change them per test. The days also apply to other tests of the same company for the same skill. A result overturned on appeal does not count.

## Rules the code keeps

- The employer is asked, and the answers are kept, only while the employee agrees. Taking the agreement back deletes all answers. The employer never sees the employee's answers. No answer changes a person's score.
- Reports for partners count only people who agreed, hide groups under ten, and round every figure.
- An upheld complaint shows the employer its kind and month, never the person, the job or the text. Only the person who complained can mark it solved.
- A proof link shows all proof of a chosen skill, also when it disagrees. Only a hash of the link is stored.

## Languages

The signed-in screens use the platform's texts, so they are offered in every language: English, French and Arabic are written by hand, the others are translated by machine on first use. The two public pages, the proof link and the employer facts, are in English, French and Arabic only.

## Not checked yet

- Partner reports round and hide small groups, but a partner that adds and removes single people and compares reports could still guess something. A fixed yearly report would close this.
- A badge has not been tried in an outside badge checker or wallet.
- The live database, real emails and real Didit checks were not used.
- French and Arabic texts need a reading by a native speaker, and the consent texts a legal review.
