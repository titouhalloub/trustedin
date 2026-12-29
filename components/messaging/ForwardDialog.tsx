import { fetchConversations } from '@/lib/conversations';
import { useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { chatMediaPath } from '@/lib/chatMedia';
import { getInitials } from '@/lib/utils';
import type { MessageType } from './Message';
import { useVisitorT } from '@/components/platform/visitor';

interface Target {
  id: number;
  other_participant?: { id: string; full_name?: string | null; avatar_url?: string | null } | null;
}

interface Props {
  message: MessageType | null;
  currentUserId: string;
  currentConversationId?: number;
  onClose: () => void;
}

/** Sends a copy of a message to another conversation of the signed-in user. */
export function ForwardDialog({ message, currentUserId, currentConversationId, onClose }: Props) {
  const { t } = useVisitorT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);

  useEffect(() => {
    if (!message || !supabase) return;
    setTargets(null);
    fetchConversations<Target>(supabase, currentUserId).then(({ conversations, error }) => {
      if (error) {
        toast({ title: t('Could not load your conversations'), description: t(error.message), variant: 'destructive' });
        setTargets([]);
        return;
      }
      setTargets(conversations.filter((c) => c.id !== currentConversationId));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message, supabase, currentUserId, currentConversationId]);

  const forward = async (target: Target) => {
    if (!message) return;
    setSendingId(target.id);

    let media_url: string | null = null;
    let media_type: string | null = null;
    const source = chatMediaPath(message.media_url);
    if (source) {
      // Attachments are readable only by the people in their own conversation, so copy the file.
      const name = source.split('/').pop() as string;
      const dest = `chat_media/${target.id}/${Date.now()}-${name}`;
      const { error: copyError } = await supabase.storage.from('chat_media').copy(source, dest);
      if (copyError) {
        toast({ title: t('Could not forward the attachment'), description: t(copyError.message), variant: 'destructive' });
        setSendingId(null);
        return;
      }
      media_url = supabase.storage.from('chat_media').getPublicUrl(dest).data.publicUrl;
      media_type = message.media_type ?? null;
    }

    const row: Record<string, unknown> = {
      content: message.content,
      sender_id: currentUserId,
      conversation_id: target.id,
      media_url,
      media_type,
    };
    if (message.link_preview) row.link_preview = message.link_preview;

    const { data, error } = await supabase.from('messages').insert(row).select();
    setSendingId(null);
    if (error || !data || data.length === 0) {
      toast({ title: t('Could not forward the message'), description: t(error?.message), variant: 'destructive' });
      return;
    }
    toast({ title: t('Message forwarded') });
    onClose();
  };

  return (
    <Dialog open={!!message} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Forward to')}</DialogTitle>
        </DialogHeader>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {targets === null && <p className="p-2 text-sm text-muted-foreground">{t('Loading…')}</p>}
          {targets?.length === 0 && <p className="p-2 text-sm text-muted-foreground">{t('No other conversations yet.')}</p>}
          {targets?.map((target) => (
            <div key={target.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted">
              <Avatar className="h-8 w-8">
                <AvatarImage src={target.other_participant?.avatar_url ?? undefined} />
                <AvatarFallback>{getInitials(target.other_participant?.full_name || 'User')}</AvatarFallback>
              </Avatar>
              <span className="flex-1 truncate text-sm font-medium">{target.other_participant?.full_name || t('User')}</span>
              <Button size="sm" disabled={sendingId !== null} onClick={() => forward(target)}>
                {sendingId === target.id ? t('Sending…') : t('Send')}
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
