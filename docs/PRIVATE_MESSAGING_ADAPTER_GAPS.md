# Server adapter for the encryption library: what exists and what is missing (2026-12-03)

The library `@open-e2ee/signal-protocol-sdk` (15.0.x, **not approved**, not in the app's dependencies) expects a server adapter with about 20 methods. Status against the proposed SQL:

| Library method | Status |
|---|---|
| `send`, `subscribe`, `markDelivered` | `lib/messaging/encryptedQueue.ts` (needs `conversationId` on send) |
| `registerDevice`, `removeDevice`, `getDevices`, `getActiveDevices` | `lib/messaging/deviceRegistry.ts`, proposed SQL |
| `uploadPreKeys`, `fetchPreKeyBundle` | `lib/messaging/deviceRegistry.ts`, proposed SQL |
| `provisionIdentityKey`, `rotateIdentityKey`, `getIdentityKey` | **Missing.** The registry stores one identity key per device; the library keeps one per account. Needs an account identity table and a decision on rotation. |
| `getPreKeyInventory`, `getPreKeyCount`, `publishPlannedPreKeys`, `getEcSignedPreKeyMetadata`, `getKemLastResortPreKeyMetadata`, `clearStaleKemPreKeys` | **Missing.** Needs read functions for the caller's own key counts and ages. |
| Group methods, sealed sender | Out of scope for one-to-one chat. |
| `relayConnectionState` | Trivial; return "connected" while the queue subscription is active. |

Other open points:
- The envelope format stored in the queue is this project's own JSON wrapper around the library's envelope. Check it against the library before use.
- The queue stores `conversation_id`, which the library's envelope does not carry; the caller must supply it.
- Nothing is encrypted by the app until the library is approved and wired in.
