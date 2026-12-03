/**
 * Client for the device registry in supabase/proposed/message_devices.sql.
 * It only moves PUBLIC keys. Private keys never leave the browser.
 * Not wired into the app and not yet connected to the encryption library.
 */

export type KeyType = 'ec_signed' | 'ec_one_time' | 'kem_last_resort' | 'kem_one_time';

export interface PreKeyUpload {
  keyType: KeyType;
  keyId: number;
  publicKey: string;
  signature?: string;
}

export interface RemoteDevice {
  deviceId: number;
  registrationId: number | null;
  /** The account identity as the library defines it (public keys only). */
  identity: unknown;
}

export interface PreKeyInventory {
  ecSigned: { keyId: number; createdAtMs: number; publicKey: string } | null;
  kemLastResort: { keyId: number; createdAtMs: number; publicKey: string } | null;
  ecOneTimeCount: number;
  kemOneTimeCount: number;
}

export interface PreKeyBundle extends RemoteDevice {
  ecSigned: { keyId: number; publicKey: string; signature: string };
  kemLastResort: { keyId: number; publicKey: string; signature: string };
  ecOneTime: { keyId: number; publicKey: string } | null;
  kemOneTime: { keyId: number; publicKey: string } | null;
}

/** The part of a Supabase client this module needs. */
export interface RpcClient {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }>;
}

export const MAX_KEYS_PER_UPLOAD = 120;
const KEY_TYPES: readonly KeyType[] = ['ec_signed', 'ec_one_time', 'kem_last_resort', 'kem_one_time'];
const BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;

function assertText(label: string, value: unknown, min: number, max: number): asserts value is string {
  if (typeof value !== 'string' || value.length < min || value.length > max || !BASE64.test(value)) {
    throw new Error(`Invalid ${label}`);
  }
}

function assertInt(label: string, value: unknown, min: number, max: number): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${label}`);
  }
}

/** Checks one key before upload; throws on anything the server would reject. */
export function validatePreKey(key: PreKeyUpload): void {
  if (!KEY_TYPES.includes(key.keyType)) throw new Error('Invalid key type');
  assertInt('key id', key.keyId, 0, 2 ** 31 - 1);
  assertText('public key', key.publicKey, 16, 4096);
  const needsSignature = key.keyType === 'ec_signed' || key.keyType === 'kem_last_resort';
  if (needsSignature) assertText('signature', key.signature, 16, 512);
  else if (key.signature !== undefined) throw new Error('One-time keys have no signature');
}

async function call<T>(client: RpcClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Registers this browser as a device (optionally a specific free number) and returns its number. */
export async function registerDevice(client: RpcClient, deviceId?: number): Promise<number> {
  if (deviceId !== undefined) assertInt('device id', deviceId, 1, 5);
  return call<number>(client, 'register_message_device', { p_device_id: deviceId ?? null });
}

/** Stores the account identity (public keys) for a device. Fails if the account already has a different one. */
export async function provisionIdentity(
  client: RpcClient,
  deviceId: number,
  registrationId: number,
  identity: unknown,
): Promise<void> {
  assertInt('device id', deviceId, 1, 5);
  assertInt('registration id', registrationId, 1, 16380);
  const id = identity as { version?: unknown; x25519PublicKey?: unknown; ed25519PublicKey?: unknown } | null;
  if (!id || id.version !== 1) throw new Error('Invalid identity');
  assertText('identity key', id.x25519PublicKey, 40, 100);
  assertText('identity key', id.ed25519PublicKey, 40, 100);
  await call<null>(client, 'provision_message_identity', {
    p_device_id: deviceId,
    p_registration_id: registrationId,
    p_identity: identity,
  });
}

export async function getIdentity(client: RpcClient, userId: string): Promise<unknown | null> {
  return (await call<unknown | null>(client, 'get_message_identity', { p_user: userId })) ?? null;
}

export async function getPreKeyInventory(client: RpcClient, deviceId: number): Promise<PreKeyInventory> {
  assertInt('device id', deviceId, 1, 5);
  const r = await call<any>(client, 'message_prekey_inventory', { p_device_id: deviceId });
  const meta = (m: any) => (m ? { keyId: m.key_id, createdAtMs: Number(m.created_at_ms), publicKey: m.public_key } : null);
  return {
    ecSigned: meta(r.ec_signed),
    kemLastResort: meta(r.kem_last_resort),
    ecOneTimeCount: Number(r.ec_one_time_count),
    kemOneTimeCount: Number(r.kem_one_time_count),
  };
}

export async function revokeDevice(client: RpcClient, deviceId: number): Promise<void> {
  assertInt('device id', deviceId, 1, 5);
  await call<null>(client, 'revoke_message_device', { p_device_id: deviceId });
}

export async function uploadPreKeys(client: RpcClient, deviceId: number, keys: PreKeyUpload[]): Promise<void> {
  assertInt('device id', deviceId, 1, 5);
  for (let i = 0; i < keys.length; i += MAX_KEYS_PER_UPLOAD) {
    const batch = keys.slice(i, i + MAX_KEYS_PER_UPLOAD);
    batch.forEach(validatePreKey);
    await call<null>(client, 'upload_message_prekeys', {
      p_device_id: deviceId,
      p_keys: batch.map((k) => ({
        key_type: k.keyType,
        key_id: k.keyId,
        public_key: k.publicKey,
        signature: k.signature ?? null,
      })),
    });
  }
}

export async function listDevices(client: RpcClient, userId: string): Promise<RemoteDevice[]> {
  const rows = (await call<any[] | null>(client, 'list_message_devices', { p_user: userId })) ?? [];
  return rows.map((r) => ({
    deviceId: r.device_id,
    registrationId: r.registration_id,
    identity: r.identity,
  }));
}

/** Returns null when the contact is not reachable or has not published keys yet. */
export async function fetchPreKeyBundle(
  client: RpcClient,
  userId: string,
  deviceId: number,
): Promise<PreKeyBundle | null> {
  assertInt('device id', deviceId, 1, 5);
  const r = await call<any | null>(client, 'fetch_prekey_bundle', { p_user: userId, p_device_id: deviceId });
  if (!r) return null;
  const key = (k: any) => (k ? { keyId: k.key_id, publicKey: k.public_key } : null);
  return {
    deviceId: r.device_id,
    registrationId: r.registration_id,
    identity: r.identity,
    ecSigned: { keyId: r.ec_signed.key_id, publicKey: r.ec_signed.public_key, signature: r.ec_signed.signature },
    kemLastResort: {
      keyId: r.kem_last_resort.key_id,
      publicKey: r.kem_last_resort.public_key,
      signature: r.kem_last_resort.signature,
    },
    ecOneTime: key(r.ec_one_time),
    kemOneTime: key(r.kem_one_time),
  };
}
