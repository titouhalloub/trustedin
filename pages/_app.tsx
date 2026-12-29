import '../styles/globals.css';
import type { AppProps } from 'next/app';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { createPagesBrowserClient } from '@supabase/auth-helpers-nextjs';
import { SessionContextProvider, Session } from '@supabase/auth-helpers-react';
import { ChatProvider } from '../contexts/ChatContext';
import { AuthGuard } from '@/components/AuthGuard';
import { Toaster } from '@/components/ui/toaster';
import { AppShell } from '@/components/AppShell';
import { Direction } from '@/components/platform/direction';
import { MotionProvider } from '@/components/motion';
import { ProgressBar } from '@/components/motion/progress';

// The chat window is loaded after the page itself.
const ChatDock = dynamic(() => import('@/components/messaging/ChatDock').then((m) => m.ChatDock), { ssr: false });

function MyApp({ Component, pageProps }: AppProps<{ initialSession: Session }>) {
  // One client for the whole visit.
  const [supabaseClient] = useState(() =>
    createPagesBrowserClient({
      // supabaseUrl and supabaseKey are read from environment variables
    })
  );

  return (
    <SessionContextProvider supabaseClient={supabaseClient} initialSession={pageProps.initialSession}>
      <Direction>
      <ChatProvider>
        <MotionProvider>
          <ProgressBar />
          <AuthGuard>
            <AppShell bare={'bare' in Component}>
              <Component {...pageProps} />
            </AppShell>
          </AuthGuard>
          <ChatDock />
          <Toaster />
        </MotionProvider>
      </ChatProvider>
      </Direction>
    </SessionContextProvider>
  );
}

export default MyApp;