import { useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { chatMediaPath } from '@/lib/chatMedia';

const LINK_LIFETIME_SECONDS = 60 * 60;

/** A temporary link to a chat attachment; storage rules limit it to participants. */
export function useChatMediaUrl(value?: string | null): string | null {
  const supabase = useSupabaseClient();
  const [url, setUrl] = useState<string | null>(null);
  const path = chatMediaPath(value);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    if (!path || !supabase) return;

    const sign = async () => {
      const { data, error } = await supabase.storage
        .from('chat_media')
        .createSignedUrl(path, LINK_LIFETIME_SECONDS);
      if (!cancelled && !error) setUrl(data?.signedUrl ?? null);
    };
    sign();
    // Renew before expiry so a window left open keeps working.
    const timer = setInterval(sign, (LINK_LIFETIME_SECONDS - 300) * 1000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [path, supabase]);

  return url;
}
