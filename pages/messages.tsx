import { useState, useEffect, useRef } from 'react';
import { MessageSquare } from 'lucide-react';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { User } from '@supabase/supabase-js';
import { useRouter } from 'next/router';

import { ConversationList } from '@/components/messaging/ConversationList';
import { ChatWindow } from '@/components/messaging/ChatWindow';
import { useSupabaseClient } from '@supabase/auth-helpers-react';

// Import the simplified Conversation type
import { Conversation, ParticipantProfile } from '@/contexts/ChatContext';

interface MessagesPageProps {
  user: User;
  initialConversations: Conversation[];
}

export default function MessagesPage({ user, initialConversations }: MessagesPageProps) {
  const router = useRouter();
  const { conversationId } = router.query;
  const supabase = useSupabaseClient();
  
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  // Phones show either the list or the chat. The first conversation is selected by default for
  // wide screens, so the chat only opens on a phone after a tap or a ?conversationId link.
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  useEffect(() => {
    if (conversationId) setMobileChatOpen(true);
  }, [conversationId]);

  // A conversation that was just created (e.g. from a profile's Message button) is not in the list
  // the page was loaded with, so fetch the list again once for that id.
  const refreshedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!conversationId || !supabase) return;
    const id = Number(conversationId);
    if (conversations.some((c) => c.id === id) || refreshedFor.current === id) return;
    refreshedFor.current = id;
    supabase.rpc('get_my_conversations_list').then(({ data }) => {
      if (data) setConversations(data as Conversation[]);
    });
  }, [conversationId, conversations, supabase]);

  const handleSelect = (conversation: Conversation) => {
    setSelectedConversation(conversation);
    setMobileChatOpen(true);
    // Keep the address in step with the chat so the link can be shared and reloaded.
    router.replace({ pathname: '/messages', query: { conversationId: conversation.id } }, undefined, {
      shallow: true,
      scroll: false,
    });
  };

  const handleBack = () => {
    setMobileChatOpen(false);
    if (conversationId) router.replace('/messages', undefined, { shallow: true });
  };

  // Choose the conversation named in the address (a profile's Message button, a reload, a shared
  // link), or the first one when there is none. This must NOT depend on the current selection:
  // otherwise it would undo every click by snapping back to the address's or the first conversation.
  useEffect(() => {
    if (conversations.length === 0) return;
    if (conversationId) {
      const target = conversations.find((c) => c.id === Number(conversationId));
      if (target) setSelectedConversation((prev) => (prev?.id === target.id ? prev : target));
    } else {
      setSelectedConversation((prev) => prev ?? conversations[0]);
    }
  }, [conversationId, conversations]);

  if (!supabase) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="flex bg-background max-w-screen-2xl mx-auto">
      <main className="w-full h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)] md:p-4">
       <div className="flex h-full overflow-hidden bg-card md:rounded-2xl md:border md:border-border/60 md:shadow-sm">
        <div className={`${mobileChatOpen ? 'hidden' : 'flex'} md:flex w-full md:w-80 lg:w-96 md:shrink-0 md:border-r md:border-border/60 flex-col`}>
          <ConversationList 
            conversations={conversations} 
            onSelectConversation={handleSelect}
            selectedConversationId={selectedConversation?.id}
          />
        </div>
        <div className={`${mobileChatOpen ? 'flex' : 'hidden'} md:flex min-w-0 flex-1 flex-col`}>
          {selectedConversation ? (
            <ChatWindow 
              key={selectedConversation.id}
              conversation={selectedConversation} 
              currentUser={user} 
              onBack={handleBack}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <MessageSquare className="h-10 w-10 opacity-40" />
              <p className="text-sm">Select a conversation to start messaging.</p>
            </div>
          )}
        </div>
       </div>
      </main>
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { redirect: { destination: '/auth', permanent: false } };
  }

  // Call the new RPC to get all conversations, perfectly formatted.
  const { data: initialConversations, error } = await supabase
    .rpc('get_my_conversations_list');

  if (error) console.error('Error fetching conversations:', error.message);

  // Conversations with people this member blocked are hidden, not deleted.
  const { data: blocks } = await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', user.id);
  const blocked = new Set((blocks || []).map((row) => row.blocked_id));

  return {
    props: {
      user,
      initialConversations: ((initialConversations as Conversation[]) || []).filter((c) => !blocked.has(c.other_participant?.id)),
    },
  };
};