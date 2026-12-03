/**
 * Browser client for @open-e2ee/signal-protocol-sdk, wired to the Supabase relay adapter.
 * Only loaded when isEncryptedMessagingEnabled() is true. Not tested against a database or a browser.
 * Keys and ratchet state live in the SDK's device-local store (browser SQLite in the origin private file system).
 */
import { createSupabaseRelay } from './supabaseRelayAdapter';

export interface DecryptedChatMessage {
  id: string;
  senderId: string;
  text: string;
  at: number;
}

export interface E2eeSession {
  send(peerUserId: string, text: string): Promise<void>;
  onMessage(handler: (message: DecryptedChatMessage) => void): () => void;
  close(): void;
}

/** Content is documented as "typically JSON". Show a text field if there is one, otherwise the raw string. */
export function extractText(content: string): string {
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object') {
      for (const key of ['text', 'content', 'body']) {
        if (typeof (parsed as any)[key] === 'string') return (parsed as any)[key];
      }
    }
    if (typeof parsed === 'string') return parsed;
  } catch {
    /* plain string */
  }
  return content;
}

/** One session per signed-in user per browser tab. The caller closes it on sign-out. */
export async function openE2eeSession(supabase: any, userId: string): Promise<E2eeSession> {
  const [{ createSignalProtocolClient }, { webSqliteStore }] = await Promise.all([
    import('@open-e2ee/signal-protocol-sdk'),
    import('@open-e2ee/signal-protocol-sdk/local/store/web-sqlite'),
  ]);
  const storage = await webSqliteStore();
  const relay = createSupabaseRelay(supabase);
  const signal: any = await createSignalProtocolClient({
    identity: { userId },
    adapters: { storage, relay: relay as any },
  } as any);

  const handlers = new Set<(m: DecryptedChatMessage) => void>();
  signal.registerHook('onMessageDecrypted', async (envelope: any) => {
    const message: DecryptedChatMessage = {
      id: envelope.messageId,
      senderId: envelope.senderId,
      text: extractText(envelope.content),
      at: envelope.timestamp ?? envelope.receivedAt ?? Date.now(),
    };
    handlers.forEach((h) => h(message));
  });
  signal.startRelaySubscription();

  return {
    send: async (peerUserId, text) => {
      await signal.send(peerUserId, text);
    },
    onMessage: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    close: () => {
      try {
        signal.stopRelaySubscription?.();
        signal.close?.();
      } catch {
        /* already closed */
      }
    },
  };
}
