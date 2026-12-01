# Encryption library trial: `@open-e2ee/signal-protocol-sdk` 15.0.0

**Date:** 2026-12-01
**Verdict:** worth continuing. **Not approved** for production.

This folder is isolated. It does not add the library to the app.

```bash
cd spikes/e2ee
npm ci --ignore-scripts
npm run spike   # needs Playwright's Chromium (npx playwright install chromium)
```

`queue-relay.js` is an in-memory test server with no authentication. Do not reuse it in production.

## Observed (one page in Chromium, separate store per user)

| Check | Result |
|---|---|
| Send while the recipient is offline | 1 encrypted message queued, delivered later, then removed |
| Message text visible on the test server | Not found |
| Same message delivered twice | Not read twice |
| One byte changed, first-contact messages (21 positions) | 7 rejected, 14 read with the original text, 0 read with altered text |
| One byte changed, established conversation (21 positions) | 21 rejected; the next message worked |
| IndexedDB store, client closed and reopened | Same identity key; earlier and queued messages received |
| Undelivered message after 30 days | Removed (expiry is enforced by the test server, not the library) |
| Recipient's keys swapped by the server after first contact | New key holder read nothing; sender was warned; a later send failed with `UntrustedIdentityError` |
| Bundle (trial code included) | 2,092 KB minified, 773 KB gzipped |

## What it means

- The application must write and secure the server side: the package ships no relay server. The trial implemented about 20 methods, including device registration and key upload.
- The first message sent after a key swap was reported as sent, although the new key holder could not read it. The app needs delivery receipts.
- A key swapped **before** first contact was not tested. Expect it to be trusted unless users compare safety numbers.
- The IndexedDB store keeps its encryption key on the same origin, so injected script can read it.
- The maintainers state that no independent firm has audited the library.

## Checklist from `docs/PRIVATE_MESSAGING_E2EE_LIBRARY_EVALUATION.md`

| Item | Status |
|---|---|
| Pin exact version, commit lockfile | Done; `npm audit` reported 0 vulnerabilities |
| Inspect package, dependencies, licence | Partly: licence `MIT OR Apache-2.0`; provenance signatures not checked |
| Browser bundle | Partly: esbuild only, not the Next.js build |
| Two independent browser profiles | Not done: one page, separate stores |
| Round trip, replay, reordering, key change | Partly: reordering and safety-number comparison not tested |
| Persistence and recovery | Partly: client restart only; no recovery or reset |
| Custom delivery adapter, no hosted relay | Done with the in-memory test server |
| Signaling authorization | Not done |
| Attachments | Not done |
| Multiple devices, revocation | Not done |
| Independent security review plan | Not done |
