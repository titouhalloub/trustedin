# TrustedIn: private messaging and security plan

Status on 2026-12-04. "Untested" means it compiles and passes the automated checks (CI), but nobody has run it by hand or against real data.

## 1. Done

### Verification and security
- Employer experience-verification link is separate from Didit identity verification. It lasts 30 days, can always be copied and can be replaced.
- The 60-second limit applies only to an admin viewing identity documents.
- The `chat_media` storage bucket is private. Files are served through signed links.
- Didit is connected (confirmed by you).

### Chat (current, readable on the server)
- Text and image messaging between two accounts works (confirmed by you).
- New messages appear without a refresh: live updates plus a 5-second refresh as a fallback.
- Crash on accounts with an empty name is fixed.

### Encrypted messaging foundation
- Design: architecture, threat model, queue design, library evaluation and library gap document in `docs/`.
- Library `@open-e2ee/signal-protocol-sdk` 15.0.0 approved and installed (exact version).
- App upgraded to React 19 and Next 15.5 (PR #18). Replaced `react-beautiful-dnd` with `@hello-pangea/dnd` and `react-quill` with `react-quill-new`. `.npmrc` sets `legacy-peer-deps=true`.
- Client modules: device registry, encrypted offline queue (30 days, ciphertext only), feature switch, Supabase relay adapter.
- Encrypted text chat screen behind the switch (PR #19, merged). Off by default. **Untested.**

## 2. Open pull requests

| PR | What | State |
|---|---|---|
| #8, #4 | Older PRs | Never reviewed |
| #14 | Live message polling | Merged, but GitHub still lists it as open: close it |

## 3. To do

### A. Make encrypted text chat real (blocks everything else)
1. Check the two proposed SQL files (`supabase/proposed/message_devices.sql`, `encrypted_message_queue.sql`) against the live schema.
2. Apply them to a **copy** of the database, not production.
3. Turn the switch on for a Preview deployment only (see section 5).
4. Test with two accounts in two browsers: send, receive, reload, second device, key change warning.
5. Fix what breaks. Confirm the decrypted message format (plain text or JSON with a `text` field).

### B. Encrypted images and files
- Encrypt each file in the browser with a random key; send the key inside the encrypted message; upload only ciphertext to `chat_media`.
- Previews and thumbnails generated on the device.
- Building blocks exist (`encryptedChunkTransfer.ts`, library attachments); none is connected to the chat screen.
- Until then, media in encrypted mode is not possible, and media with the switch off stays readable on the server.

### C. Product decisions needed from you
- Score change when a claim is confirmed.
- First-contact trust (who may message whom first).
- Read receipts.
- Who may read the offline queue.
- Identity key rotation policy (currently the adapter refuses it).
- Keep decrypted history in the browser (plaintext on the device) or require a stronger local protection.

### D. Cleanup and hardening
- Floating chat window (`FloatingChatWindow.tsx`) does not use the encrypted path.
- Replace the emoji picker (`@emoji-mart/react` has no React 19 support) so `legacy-peer-deps` can be removed.
- Review PRs #8 and #4. Close stale PR #14.
- Fill the profile names that are still empty (one profile left).
- Add a content security policy that allows `wasm-unsafe-eval` if one is ever introduced (the browser store needs it).
- Independent security review of the encryption integration (the library itself has no independent audit).

### E. User-only items
- Vercel: `DIDIT_WEBHOOK_SECRET` set (you said Didit is connected); mark sensitive secrets as sensitive.
- Resend: verify the sending domain.
- Supabase: turn on leaked-password protection; apply the Postgres security update.
- Confirm 3 of 4 profiles are admins.
- Test the pending employer link (valid until 30 Dec).
- Hand-test the React 19 upgrade: emoji picker, candidate drag-and-drop, job description editor.

## 4. Next focus: UI/UX
Candidates to cover when we start (tell me the order):
- Chat screen look and feel (encrypted and plain), message states (sending, delivered, failed), empty and error states.
- Trust cues: lock indicator, key change warning screen, verified badges.
- Conversation list and floating window consistency.
- Mobile layout.

## 5. Switch reference
`NEXT_PUBLIC_E2EE_MESSAGING=on` turns encrypted text chat on. Anything else, or unset, keeps the old chat.
Vercel: Project, Settings, Environment Variables. Set for Preview first, then redeploy (the value is fixed at build time). Locally: `.env.local`, then restart the dev server.
Do not turn it on before step A2 is done. Production should have it unset: check in Vercel.

## 6. Known limits today
- Chat messages are stored as readable text on Supabase until encrypted chat is live and used.
- Encrypted history lives only in the browser's local storage (last 500 messages per chat); clearing site data loses it.
- Nothing in the encrypted path has run in a browser or against a database.
