# Private messaging threat model (first draft, 2026-12-01)

Status: draft for review. Not tested. Covers the encrypted offline queue plus direct transfer.

| Threat | Risk | Planned control | Status |
|---|---|---|---|
| TrustedIn database leak | Metadata (who, when, size) exposed; ciphertext only | Minimal fields, 30-day expiry, delete on delivery | Proposed SQL |
| Another user reads the queue | Messages read or deleted | Row rules: only the recipient reads and deletes | Proposed SQL, untested |
| Spoofed sender | Fake messages | Sender must equal the signed-in user; encryption layer authenticates the sender device | Row rule proposed; encryption not built |
| Server swaps a user's keys | Silent interception | Key-change warning, safety-number comparison | Seen in trial after first contact; first contact is open |
| Altered or repeated messages | Corrupt or duplicated chat | Authenticated encryption, message ids | Seen in trial |
| Page script injection (XSS) | Keys readable by script | Strict content security policy, dependency review | Not started |
| Lost or stolen device | Old messages and future access | Device list, removal, key reset | Proposed SQL (`message_devices.sql`), untested |
| Queue flooding | Storage cost, abuse | 64 KB cap per envelope; add per-user rate and total limits | Cap proposed; limits open |
| Stale queue after expiry | Data kept too long | Daily purge job | Function proposed; schedule open |
| Shared-link and file leaks | Chat files exposed | Private bucket, signed links | Done on live site |

## Open decisions
1. First-contact trust: trust on first use, or require safety-number comparison for verified profiles.
2. Whether receipts and read state are kept, and for how long.
3. Production access to the queue: through row rules (as proposed) or a server-only service.
4. Prekey draining: a contact can use up another user's one-time keys. Proposed limits: only people who share a conversation may fetch, and a last-resort key is always available. Add a rate limit before launch.
5. Device registration is only as strong as the signed-in session. Consider asking for a recent sign-in before adding a device.
