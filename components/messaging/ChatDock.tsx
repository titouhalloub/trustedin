import { useChat } from '@/contexts/ChatContext';
import { useUser } from '@supabase/auth-helpers-react';
import { FloatingChatWindow } from './FloatingChatWindow';
import { useT } from '@/components/platform/kit';

export function ChatDock() {
  const { openChats } = useChat();
  const user = useUser();
  const { dir } = useT(!!user);

  if (openChats.length === 0 || !user) {
    return null;
  }

  return (
    <div className={`fixed bottom-0 z-50 flex items-end gap-4 ${dir === 'rtl' ? 'left-4' : 'right-4'}`}>
      {openChats.map(chat => <FloatingChatWindow key={chat.id} conversation={chat} currentUser={user} />)}
    </div>
  );
}