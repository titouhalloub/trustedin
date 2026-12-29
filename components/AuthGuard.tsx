import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useSessionContext } from '@supabase/auth-helpers-react';
import { Loader2 } from 'lucide-react';
import { isAuthRoute, isPublicRoute, safeRedirectPath } from '@/lib/routes';
import { useVisitorT } from '@/components/platform/visitor';

interface AuthGuardProps {
  children: React.ReactNode;
}

/**
 * Sends signed-out visitors to the sign-in page and signed-in ones past it. This only decides what is
 * shown: the data itself is protected by the API routes and the database policies.
 */
export const AuthGuard = ({ children }: AuthGuardProps) => {
  const { t } = useVisitorT();
  const { isLoading, session } = useSessionContext();
  const router = useRouter();
  const signedIn = !!session?.user;
  const publicPage = isPublicRoute(router.pathname);
  const needsSignIn = !isLoading && !signedIn && !publicPage;

  useEffect(() => {
    if (isLoading || !router.isReady) return;
    if (needsSignIn) {
      router.replace(`/auth?redirect=${encodeURIComponent(router.asPath)}`);
    } else if (signedIn && isAuthRoute(router.pathname)) {
      router.replace(safeRedirectPath(router.query.redirect));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, signedIn, needsSignIn, router.isReady, router.pathname]);

  // Public pages render straight away, which also lets search engines and link previews read them.
  if (!publicPage && (isLoading || needsSignIn)) {
    return (
      <div role="status" aria-label={t('Loading')} className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
};
