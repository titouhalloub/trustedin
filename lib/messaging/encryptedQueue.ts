/**
 * Client for the encrypted offline queue in supabase/proposed/encrypted_message_queue.sql.
 * The server only ever sees ciphertext. Not wired into the app and not yet connected to the library.
 */

export interface QueuedEnvelope {
  targetUserId: string;
  targetDeviceId: number;
  senderUserId: string;
  senderDeviceId: number;
  ciphertext: string | Uint8Array;
  [field: string]: unknown;
}

/** The part of a Supabase client this module needs. */
export interface QueueClient {
  from(table: string): any;
  channel?(name: string): any;
  removeChannel?(channel: any): unknown;
}

export const QUEUE_TABLE = 'encrypted_message_queue';
export const MAX_ENVELOPE_BYTES = 65536;
export const MAX_ATTEMPTS_PER_ENVELOPE = 5;
export const DEFAULT_POLL_MS = 5000;

const BYTES_MARK = '__bytes';

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function fromBase64(text: string): Uint8Array {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Envelope to the bytes stored in the queue. */
export function encodeEnvelope(envelope: QueuedEnvelope): Uint8Array {
  const wire = {
    ...envelope,
    ciphertext:
      envelope.ciphertext instanceof Uint8Array ? { [BYTES_MARK]: toBase64(envelope.ciphertext) } : envelope.ciphertext,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(wire));
  if (bytes.length > MAX_ENVELOPE_BYTES) throw new Error('Message is too large for the queue');
  return bytes;
}

/** Bytes stored in the queue back to an envelope. Throws on anything that is not a valid envelope. */
export function decodeEnvelope(bytes: Uint8Array): QueuedEnvelope {
  const wire = JSON.parse(new TextDecoder().decode(bytes));
  if (!wire || typeof wire !== 'object') throw new Error('Invalid envelope');
  const c = wire.ciphertext;
  const ciphertext = c && typeof c === 'object' && typeof c[BYTES_MARK] === 'string' ? fromBase64(c[BYTES_MARK]) : c;
  if (typeof ciphertext !== 'string' && !(ciphertext instanceof Uint8Array)) throw new Error('Invalid envelope');
  if (typeof wire.targetUserId !== 'string' || typeof wire.senderUserId !== 'string') throw new Error('Invalid envelope');
  return { ...wire, ciphertext };
}

/** Postgres bytea as sent to and returned by Supabase: "\x" followed by hex. */
export function toByteaHex(bytes: Uint8Array): string {
  let hex = '\\x';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex;
}

export function fromByteaHex(value: string): Uint8Array {
  if (typeof value !== 'string' || !value.startsWith('\\x') || (value.length - 2) % 2 !== 0) {
    throw new Error('Invalid stored bytes');
  }
  const bytes = new Uint8Array((value.length - 2) / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(2 + i * 2, 4 + i * 2), 16);
  return bytes;
}

/** Adds an encrypted envelope to the recipient's queue. Returns the queue row id. */
export async function enqueueEnvelope(
  client: QueueClient,
  envelope: QueuedEnvelope,
  conversationId: string,
): Promise<{ id: string; createdAt: string }> {
  const bytes = encodeEnvelope(envelope);
  const { data, error } = await client
    .from(QUEUE_TABLE)
    .insert({
      sender_id: envelope.senderUserId,
      recipient_id: envelope.targetUserId,
      conversation_id: conversationId,
      sender_device_id: envelope.senderDeviceId,
      recipient_device_id: envelope.targetDeviceId,
      ciphertext: toByteaHex(bytes),
    })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, createdAt: data.created_at };
}

export interface QueuedItem {
  id: string;
  envelope: QueuedEnvelope;
}

/** Reads waiting envelopes for one device, oldest first. Entries that cannot be decoded are returned in `broken`. */
export async function readQueue(
  client: QueueClient,
  userId: string,
  deviceId: number,
  limit = 100,
): Promise<{ items: QueuedItem[]; broken: string[] }> {
  const { data, error } = await client
    .from(QUEUE_TABLE)
    .select('id, ciphertext, created_at')
    .eq('recipient_id', userId)
    .eq('recipient_device_id', deviceId)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  const items: QueuedItem[] = [];
  const broken: string[] = [];
  for (const row of data ?? []) {
    try {
      items.push({ id: row.id, envelope: decodeEnvelope(fromByteaHex(row.ciphertext)) });
    } catch {
      broken.push(row.id);
    }
  }
  return { items, broken };
}

/** Deletes envelopes the device has handled. The database only lets the recipient do this. */
export async function acknowledge(client: QueueClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await client.from(QUEUE_TABLE).delete().in('id', ids);
  if (error) throw new Error(error.message);
}

export interface QueueSubscriptionOptions {
  pollMs?: number;
  onError?: (error: unknown) => void;
}

/**
 * Delivers waiting and new envelopes to `onEnvelope`, then acknowledges each one.
 * A live update triggers an immediate read; polling is the backup.
 * If `onEnvelope` throws, the envelope stays queued and is retried, up to 5 times per session.
 * Returns a function that stops everything.
 */
export function subscribeToQueue(
  client: QueueClient,
  userId: string,
  deviceId: number,
  onEnvelope: (envelope: QueuedEnvelope, id: string) => void | Promise<void>,
  options: QueueSubscriptionOptions = {},
): () => void {
  const attempts = new Map<string, number>();
  let stopped = false;
  let running = false;
  let again = false;

  const tick = async (): Promise<void> => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const { items, broken } = await readQueue(client, userId, deviceId);
        const done: string[] = [...broken];
        for (const item of items) {
          if (stopped) break;
          if ((attempts.get(item.id) ?? 0) >= MAX_ATTEMPTS_PER_ENVELOPE) continue;
          try {
            await onEnvelope(item.envelope, item.id);
            done.push(item.id);
          } catch (error) {
            attempts.set(item.id, (attempts.get(item.id) ?? 0) + 1);
            options.onError?.(error);
          }
        }
        await acknowledge(client, done);
      } while (again && !stopped);
    } catch (error) {
      options.onError?.(error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    if (typeof document === 'undefined' || !document.hidden) void tick();
  }, options.pollMs ?? DEFAULT_POLL_MS);

  let channel: any = null;
  try {
    channel = client.channel
      ?.(`encrypted-queue:${userId}:${deviceId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: QUEUE_TABLE, filter: `recipient_id=eq.${userId}` },
        () => void tick(),
      )
      .subscribe();
  } catch (error) {
    options.onError?.(error);
  }

  void tick();
  return () => {
    stopped = true;
    clearInterval(timer);
    if (channel) client.removeChannel?.(channel);
  };
}
