import { useEffect, useRef, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Send, Lock } from 'lucide-react';
import { EmojiPicker } from '@/components/ui/emoji-picker';
import { openE2eeSession, type DecryptedChatMessage, type E2eeSession } from '@/lib/messaging/e2eeClient';

interface Props {
  conversationId: string;
  currentUserId: string;
  peerUserId: string;
}

const historyKey = (conversationId: string) => `e2ee-history:${conversationId}`;

function loadHistory(conversationId: string): DecryptedChatMessage[] {
  try {
    return JSON.parse(localStorage.getItem(historyKey(conversationId)) || '[]');
  } catch {
    return [];
  }
}

function saveHistory(conversationId: string, items: DecryptedChatMessage[]) {
  try {
    localStorage.setItem(historyKey(conversationId), JSON.stringify(items.slice(-500)));
  } catch {
    /* storage unavailable: history is lost on reload */
  }
}

/** Text-only encrypted chat. Decrypted history is kept on this device only; it cannot be rebuilt from the server. */
export function EncryptedChatPanel({ conversationId, currentUserId, peerUserId }: Props) {
  const supabase = useSupabaseClient();
  const [items, setItems] = useState<DecryptedChatMessage[]>(() => loadHistory(conversationId));
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [error, setError] = useState('');
  const session = useRef<E2eeSession | null>(null);

  const add = (m: DecryptedChatMessage) =>
    setItems((prev) => {
      if (prev.some((p) => p.id === m.id)) return prev;
      const next = [...prev, m].sort((a, b) => a.at - b.at);
      saveHistory(conversationId, next);
      return next;
    });

  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    openE2eeSession(supabase, currentUserId)
      .then((s) => {
        if (cancelled) return s.close();
        session.current = s;
        off = s.onMessage((m) => {
          if (m.senderId === peerUserId) add(m);
        });
        setStatus('ready');
      })
      .catch((e) => {
        setError(e?.message || 'Could not start encrypted chat');
        setStatus('error');
      });
    return () => {
      cancelled = true;
      off?.();
      session.current?.close();
      session.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, currentUserId, peerUserId, conversationId]);

  const send = async () => {
    const body = text.trim();
    if (!body || !session.current) return;
    setText('');
    try {
      await session.current.send(peerUserId, body);
      add({ id: `local-${Date.now()}`, senderId: currentUserId, text: body, at: Date.now() });
    } catch (e: any) {
      setError(e?.message || 'Send failed');
      setText(body);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1 px-3 py-1 text-xs text-muted-foreground border-b">
        <Lock className="h-3 w-3" /> End-to-end encrypted (text only)
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {status === 'starting' && <p className="text-sm text-muted-foreground">Starting secure session…</p>}
        {status === 'error' && <p className="text-sm text-red-600">{error}</p>}
        {items.map((m) => (
          <div key={m.id} className={m.senderId === currentUserId ? 'text-right' : 'text-left'}>
            <span className="inline-block rounded-lg bg-muted px-3 py-1 text-sm">{m.text}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-2 p-3 border-t">
        <Input
          value={text}
          disabled={status !== 'ready'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Encrypted message"
        />
        <EmojiPicker placement="above" align="right" onSelect={(emoji) => setText((prev) => prev + emoji)} />
        <Button onClick={send} disabled={status !== 'ready' || !text.trim()} size="icon">
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
