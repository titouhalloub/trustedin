import { useState, useEffect } from 'react';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { User } from '@supabase/supabase-js';
import { useRouter } from 'next/router';

import { ConversationList } from '@/components/messaging/ConversationList';
import { ChatWindow } from '@/components/messaging/ChatWindow';
import { ProfileSidebar } from '../components/ProfileSidebar';
import { useSupabaseClient } from '@supabase/auth-helpers-react';

// Import the simplified Conversation type
import { Conversation, ParticipantProfile } from '@/contexts/ChatContext';

interface MessagesPageProps {
  user: User;
  profile: any;
  initialConversations: Conversation[];
  initialSession: any;
}

export default function MessagesPage({ user, profile, initialConversations, initialSession }: MessagesPageProps) {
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

  const handleSelect = (conversation: Conversation) => {
    setSelectedConversation(conversation);
    setMobileChatOpen(true);
  };

  const handleBack = () => {
    setMobileChatOpen(false);
    if (conversationId) router.replace('/messages', undefined, { shallow: true });
  };

  useEffect(() => {
    // This effect synchronizes the selected conversation with the URL or defaults to the first.
    if (conversations.length > 0) {
      // Determine the target conversation: either from the URL or the first in the list.
      const targetId = conversationId ? Number(conversationId) : conversations[0].id;
      const targetConversation = conversations.find(c => c.id === targetId);

      // Only update state if the target conversation is different from the currently selected one.
      // This is the key change that prevents an infinite re-render loop.
      if (targetConversation && targetConversation.id !== selectedConversation?.id) {
        setSelectedConversation(targetConversation);
      }
    }
  }, [conversationId, conversations, selectedConversation]);

  if (!supabase) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="flex bg-background max-w-screen-2xl mx-auto">
      <aside className="w-1/5 xl:w-1/4 sticky top-14 h-[calc(100vh-3.5rem)] hidden md:block p-6">
        <ProfileSidebar profile={profile} onOpenLinkedInPost={() => {}} />
      </aside>
      <main className="w-full md:w-4/5 xl:w-3/4 flex h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-3.5rem)]">
        <div className={`${mobileChatOpen ? 'hidden' : 'flex'} md:flex w-full md:w-1/3 border-r border-border flex-col`}>
          <ConversationList 
            conversations={conversations} 
            onSelectConversation={handleSelect}
            selectedConversationId={selectedConversation?.id}
          />
        </div>
        <div className={`${mobileChatOpen ? 'flex' : 'hidden'} md:flex w-full md:w-2/3 flex-col`}>
          {selectedConversation ? (
            <ChatWindow 
              key={selectedConversation.id}
              conversation={selectedConversation} 
              currentUser={user} 
              onBack={handleBack}
            />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <p>Select a conversation to start messaging.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) {
    return { redirect: { destination: '/auth', permanent: false } };
  }

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();

  // Call the new RPC to get all conversations, perfectly formatted.
  const { data: initialConversations, error } = await supabase
    .rpc('get_my_conversations_list');

  if (error) console.error('Error fetching conversations:', error.message);

  return {
    props: {
      user: session.user,
      profile,
      initialConversations: initialConversations || [],
      initialSession: session,
    },
  };
};