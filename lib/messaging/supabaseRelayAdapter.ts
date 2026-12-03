/**
 * Server adapter for @open-e2ee/signal-protocol-sdk, backed by the proposed Supabase registry and queue.
 * Method names and shapes follow what the 2026-12-01 browser trial (spikes/e2ee) exercised.
 * Not tested against a real database. Not wired into the app.
 */
import {
  fetchPreKeyBundle,
  getIdentity,
  getPreKeyInventory,
  listDevices,
  provisionIdentity,
  registerDevice,
  revokeDevice,
  uploadPreKeys,
  type KeyType,
  type PreKeyUpload as RegistryPreKey,
  type RpcClient,
} from './deviceRegistry';
import { acknowledge, enqueueEnvelope, subscribeToQueue, type QueueClient, type QueuedEnvelope } from './encryptedQueue';

type SupabaseLike = RpcClient & QueueClient;

const KEY_TYPES: Record<string, KeyType> = {
  ecSignedPreKey: 'ec_signed',
  ecPreKey: 'ec_one_time',
  kemLastResortPreKey: 'kem_last_resort',
  kemOneTimePreKey: 'kem_one_time',
};
const QUEUE_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export interface LibraryPreKey {
  type: string;
  keyId: number;
  publicKey: string;
  signature?: string;
}

/** Finds a conversation both people belong to. The queue needs it to check who may send. */
export async function findSharedConversation(client: QueueClient, me: string, other: string): Promise<string> {
  const mine = await client.from('conversation_participants').select('conversation_id').eq('user_id', me);
  if (mine.error) throw new Error(mine.error.message);
  const ids = (mine.data ?? []).map((r: any) => r.conversation_id);
  if (ids.length === 0) throw new Error('No shared conversation');
  const theirs = await client
    .from('conversation_participants')
    .select('conversation_id')
    .eq('user_id', other)
    .in('conversation_id', ids)
    .limit(1);
  if (theirs.error) throw new Error(theirs.error.message);
  const found = theirs.data?.[0]?.conversation_id;
  if (!found) throw new Error('No shared conversation');
  return found;
}

function toRegistryKeys(keys: readonly LibraryPreKey[]): RegistryPreKey[] {
  return keys.map((k) => {
    const keyType = KEY_TYPES[k.type];
    if (!keyType) throw new Error(`Unknown key type: ${k.type}`);
    return { keyType, keyId: k.keyId, publicKey: k.publicKey, ...(k.signature ? { signature: k.signature } : {}) };
  });
}

export function createSupabaseRelay(
  client: SupabaseLike,
  options: { conversationFor?: (me: string, other: string) => Promise<string> } = {},
) {
  const conversationFor = options.conversationFor ?? ((me: string, other: string) => findSharedConversation(client, me, other));
  const state = { state: 'connected' as const };

  const metadata = (m: { keyId: number; createdAtMs: number; publicKey: string } | null) =>
    m && { keyId: m.keyId, createdAt: m.createdAtMs, expiresAt: m.createdAtMs + QUEUE_DAYS_MS, publicKey: m.publicKey };

  const inventory = async (deviceId: number) => {
    const inv = await getPreKeyInventory(client, deviceId);
    return {
      ecSignedPreKey: metadata(inv.ecSigned),
      kemLastResortPreKey: metadata(inv.kemLastResort),
      ecOneTimePreKeyCount: inv.ecOneTimeCount,
      kemOneTimePreKeyCount: inv.kemOneTimeCount,
    };
  };

  return {
    relayConnectionState: state,
    subscribeRelayConnectionState(listener: (s: typeof state) => void) {
      listener(state);
      return () => {};
    },

    async registerDevice(_userId: string, device: { deviceId?: number }) {
      return registerDevice(client, device.deviceId);
    },
    async getDevices(userId: string) {
      const devices = await listDevices(client, userId);
      return devices.map((d) => ({ deviceId: d.deviceId, registered: true, linked: true, enabled: true }));
    },
    async getActiveDevices(userId: string) {
      return (await listDevices(client, userId)).map((d) => ({ userId, deviceId: d.deviceId }));
    },
    async removeDevice(_userId: string, deviceId: number) {
      await revokeDevice(client, deviceId);
    },

    async provisionIdentityKey(request: { deviceId: number; registrationId: number; identity: unknown }) {
      await provisionIdentity(client, request.deviceId, request.registrationId, request.identity);
    },
    async rotateIdentityKey(): Promise<never> {
      throw new Error('Identity rotation is not supported yet');
    },
    async getIdentityKey(userId: string) {
      return getIdentity(client, userId);
    },

    async uploadPreKeys(_userId: string, deviceId: number, keys: readonly LibraryPreKey[]) {
      await uploadPreKeys(client, deviceId, toRegistryKeys(keys));
    },
    async publishPlannedPreKeys(
      _userId: string,
      deviceId: number,
      plan: (inv: Awaited<ReturnType<typeof inventory>>) => Promise<readonly LibraryPreKey[]>,
    ) {
      const keys = await plan(await inventory(deviceId));
      if (keys.length > 0) await uploadPreKeys(client, deviceId, toRegistryKeys(keys));
    },
    async getPreKeyInventory(_userId: string, deviceId: number) {
      return inventory(deviceId);
    },
    async getPreKeyCount(_userId: string, deviceId: number, type: 'ec' | 'kem') {
      const inv = await inventory(deviceId);
      return type === 'ec' ? inv.ecOneTimePreKeyCount : inv.kemOneTimePreKeyCount;
    },
    async getEcSignedPreKeyMetadata(_userId: string, deviceId: number) {
      return (await inventory(deviceId)).ecSignedPreKey;
    },
    async getKemLastResortPreKeyMetadata(_userId: string, deviceId: number) {
      return (await inventory(deviceId)).kemLastResortPreKey;
    },
    async clearStaleKemPreKeys() {
      return { cleared: 0 };
    },
    async fetchPreKeyBundle(userId: string, deviceId: number) {
      const b = await fetchPreKeyBundle(client, userId, deviceId);
      if (!b) return null;
      const one = (k: { keyId: number; publicKey: string } | null) => (k ? { keyId: k.keyId, publicKey: k.publicKey } : null);
      return {
        registrationId: b.registrationId,
        deviceId: b.deviceId,
        identity: b.identity,
        ecSignedPreKey: b.ecSigned,
        ecOneTimePreKey: one(b.ecOneTime),
        kemLastResortPreKey: b.kemLastResort,
        kemOneTimePreKey: one(b.kemOneTime),
      };
    },

    async send(envelope: QueuedEnvelope) {
      const conversationId = await conversationFor(envelope.senderUserId, envelope.targetUserId);
      const queued = await enqueueEnvelope(client, envelope, conversationId);
      const at = Date.parse(queued.createdAt);
      return {
        clientMessageId: (envelope.clientMessageId as string | undefined) ?? queued.id,
        messageId: queued.id,
        timestamp: at,
        serverTimestamp: at,
        duplicate: false,
        expiresAt: at + QUEUE_DAYS_MS,
      };
    },
    subscribe(userId: string, deviceId: number, onEnvelope: (e: QueuedEnvelope) => void | Promise<void>) {
      return subscribeToQueue(client, userId, deviceId, (envelope, id) =>
        onEnvelope({ ...envelope, id, serverTimestamp: Date.now() }),
      );
    },
    async markDelivered(envelopeId: string) {
      await acknowledge(client, [envelopeId]);
    },
  };
}
