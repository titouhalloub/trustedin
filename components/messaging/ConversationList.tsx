import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { Conversation } from '@/contexts/ChatContext';
import { getInitials } from '@/lib/utils';

interface ConversationListProps {
  conversations: Conversation[];
  onSelectConversation: (conversation: Conversation) => void;
  selectedConversationId?: number;
}

export function ConversationList({ conversations, onSelectConversation, selectedConversationId }: ConversationListProps) {
  const title = (
    <div className="flex h-14 shrink-0 items-center border-b px-4">
      <h2 className="text-base font-semibold">Messages</h2>
    </div>
  );

  if (!conversations || conversations.length === 0) {
    return (
      <div className="flex h-full flex-col">
        {title}
        <div className="flex flex-grow items-center justify-center p-6 text-center text-sm text-muted-foreground">
          <p>You have no messages yet. Start a conversation from someone&apos;s profile.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {title}
      <div className="flex-grow overflow-y-auto">
        {conversations.map((convo) => {
          const participant = convo.other_participant;
          if (!participant) return null;
          const selected = selectedConversationId === convo.id;

          return (
            <button
              type="button"
              key={convo.id}
              onClick={() => onSelectConversation(convo)}
              aria-current={selected ? 'true' : undefined}
              className={`flex w-full items-center gap-3 border-b px-4 py-3 text-start focus-visible:relative focus-visible:z-10 ${
                selected ? 'bg-accent' : 'hover:bg-accent'
              }`}
            >
              <Avatar className="h-10 w-10">
                <AvatarImage src={participant.avatar_url ?? undefined} alt={participant.full_name} />
                <AvatarFallback>{getInitials(participant.full_name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-grow">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-medium">{participant.full_name}</p>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {convo.last_message_at ? formatDistanceToNow(new Date(convo.last_message_at), { addSuffix: false }) : ''}
                  </time>
                </div>
                <p className="truncate text-[13px] text-muted-foreground">{convo.last_message?.content || 'No messages yet'}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
