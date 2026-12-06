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
    <div className="px-5 pb-3 pt-5">
      <h2 className="text-xl font-semibold tracking-tight">Messages</h2>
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
      <div className="flex-grow space-y-0.5 overflow-y-auto px-2 pb-2">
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
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selected ? 'bg-accent' : 'hover:bg-muted/60'
              }`}
            >
              <Avatar className="h-11 w-11">
                <AvatarImage src={participant.avatar_url ?? undefined} alt={participant.full_name} />
                <AvatarFallback>{getInitials(participant.full_name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-grow">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate font-medium">{participant.full_name}</p>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {convo.last_message_at ? formatDistanceToNow(new Date(convo.last_message_at), { addSuffix: false }) : ''}
                  </time>
                </div>
                <p className="truncate text-sm text-muted-foreground">{convo.last_message?.content || 'No messages yet'}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
