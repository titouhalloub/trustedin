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

## Update 2026-12-03: library installed and wired behind the switch

- Library 15.0.0 is installed (PR #18 moved the app to React 19). `lib/messaging/e2eeClient.ts` opens a client with the browser SQLite store and `createSupabaseRelay`; `components/messaging/EncryptedChatPanel.tsx` is the text-only chat; `ChatWindow.tsx` shows it only when `NEXT_PUBLIC_E2EE_MESSAGING=on`.
- **Not tested**: no database has the proposed SQL, and the client has not run in a browser. Apply `supabase/proposed/message_devices.sql` and `encrypted_message_queue.sql` to a copy first, then test with two accounts in two browsers.
- Decrypted history is kept in this browser's local storage (last 500 messages per chat). It cannot be rebuilt from the server. Clearing site data loses it. Plaintext is stored on the device.
- The browser store needs the origin private file system and a CSP that allows `wasm-unsafe-eval`. The app sets no CSP today; add that if one is introduced.
- The decrypted `content` is documented as "typically JSON"; the panel shows a `text` field when present, otherwise the raw string. Check against a real round trip.
- Text only. Images and files stay on the old path (readable on the server) until a later change.
- The floating chat window and the identity-rotation policy are not covered.
