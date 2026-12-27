import { useCallback, useEffect, useRef, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { mergeMessages, MESSAGE_POLL_MS } from './mergeMessages';
import type { MessageType } from './Message';

const PAGE = 50;
const COLUMNS = '*, sender:profiles(id, full_name, avatar_url, badge_level), link_preview';

function readRow(row: any): MessageType {
  let preview = row.link_preview;
  if (typeof preview === 'string') {
    try { preview = JSON.parse(preview); } catch { preview = null; }
  }
  return { ...row, link_preview: preview };
}

/** Messages of one conversation: the newest page first, older pages on request, live updates, and a slow safety check. */
export function useMessages(conversationId: number | string, currentUserId: string, channelName: string) {
  const supabase = useSupabaseClient();
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const active = useRef(conversationId);
  active.current = conversationId;

  const add = useCallback((rows: any[]) => {
    setMessages((current) => mergeMessages(current as any[], rows.map(readRow) as any[]) as MessageType[]);
  }, []);

  const newest = useCallback(() => supabase
    .from('messages').select(COLUMNS).eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).limit(PAGE), [supabase, conversationId]);

  useEffect(() => {
    let stopped = false;
    let loaded = false;
    setMessages([]);
    setLoading(true);
    setFailed(false);
    setHasOlder(false);

    const load = async () => {
      const { data, error } = await newest();
      if (stopped) return;
      if (error) {
        console.error('Error fetching messages:', error.message);
        if (!loaded) setFailed(true);
      } else {
        if (!loaded) setHasOlder(data.length === PAGE);
        loaded = true;
        setFailed(false);
        add(data);
      }
      setLoading(false);
    };
    load();

    const channel = supabase.channel(`${channelName}:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, async (payload) => {
        if (payload.new.sender_id === currentUserId) return; // already added when it was sent
        const { data: sender } = await supabase.from('profiles').select('id, full_name, avatar_url, badge_level').eq('id', payload.new.sender_id).maybeSingle();
        if (!stopped) add([{ ...payload.new, sender }]);
      })
      .subscribe();

    // Safety net for a missed live update.
    const timer = setInterval(() => { if (!document.hidden) load(); }, MESSAGE_POLL_MS);
    return () => { stopped = true; clearInterval(timer); supabase.removeChannel(channel); };
  }, [conversationId, currentUserId, channelName, supabase, newest, add]);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0] as any;
    if (!oldest?.created_at) return;
    setLoadingOlder(true);
    const { data, error } = await supabase
      .from('messages').select(COLUMNS).eq('conversation_id', conversationId)
      .lt('created_at', oldest.created_at).order('created_at', { ascending: false }).limit(PAGE);
    setLoadingOlder(false);
    if (active.current !== conversationId) return;
    if (error) return void console.error('Error fetching older messages:', error.message);
    setHasOlder(data.length === PAGE);
    add(data);
  }, [messages, supabase, conversationId, add]);

  const addOwn = useCallback((message: any) => add([message]), [add]);
  return { messages, loading, failed, hasOlder, loadingOlder, loadOlder, addOwn };
}
