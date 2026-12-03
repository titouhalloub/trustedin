# Server adapter for the encryption library: coverage (2026-12-03)

The library `@open-e2ee/signal-protocol-sdk` (15.0.x, approved on 2026-12-03) expects a server adapter with about 20 methods. Status against the proposed SQL:

| Library method | Status |
|---|---|
| `send`, `subscribe`, `markDelivered` | Covered: `lib/messaging/encryptedQueue.ts` and `supabaseRelayAdapter.ts` |
| `registerDevice`, `removeDevice`, `getDevices`, `getActiveDevices` | Covered: `deviceRegistry.ts`, proposed SQL |
| `provisionIdentityKey`, `getIdentityKey` | Covered: one account identity shared by all devices |
| `rotateIdentityKey` | **Not supported.** Throws. Needs a decision on who may change an identity and how contacts are warned. |
| `uploadPreKeys`, `fetchPreKeyBundle`, inventory and count methods, `publishPlannedPreKeys` | Covered: proposed SQL `message_prekey_inventory` |
| `clearStaleKemPreKeys` | Returns zero; the SQL keeps only the newest two signed keys |
| Group methods, sealed sender | Out of scope for one-to-one chat |

Other open points:
- The envelope format stored in the queue is this project's own JSON wrapper around the library's envelope. Check it against the library before use.
- The queue stores `conversation_id`, which the library's envelope does not carry; the caller must supply it.
- Nothing is encrypted by the app until the library is wired into a chat screen behind the switch.
- None of this has been run against a database. Apply the proposed SQL to a copy first.

## Blocker: installing the library in the app (2026-12-03)

`npm install @open-e2ee/signal-protocol-sdk@15.0.0` fails with an `ERESOLVE` error. The library lists `react >= 19` as an **optional** peer, and the app uses React 18. An `overrides` entry did not fix it. The 2026-12-01 trial worked because that folder has no React.

Options: (1) install with `--legacy-peer-deps` and add `.npmrc` with `legacy-peer-deps=true` (affects every install in the project), (2) upgrade the app to React 19 (large change), (3) ask the maintainers to relax the optional peer. Decision needed before the library is added. The adapter in this folder does not import the library, so it is unaffected.
