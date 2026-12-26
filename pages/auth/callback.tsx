import type { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';

// OAuth return point. The code is exchanged on the server in one step, so the
// browser never has to detect it on the landing page (which could run the
// exchange twice and leave the visitor signed out).
export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const code = typeof ctx.query.code === 'string' ? ctx.query.code : null;
  const next = typeof ctx.query.next === 'string' && ctx.query.next.startsWith('/') && !ctx.query.next.startsWith('//')
    ? ctx.query.next
    : '/feed';

  if (code) {
    const supabase = createPagesServerClient(ctx);
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // Logged so a failed sign-in can be traced in the runtime logs (message only, never the code).
      console.error('OAuth code exchange failed:', error.message);
      const hasVerifier = Object.keys(ctx.req.cookies || {}).some((name) => name.endsWith('-code-verifier'));
      const message = hasVerifier
        ? 'Sign-in failed. Please try again.'
        : 'Your sign-in session was lost, often because the sign-in was started on a different address or browser. Please open trustedin.xyz and try again.';
      return { redirect: { destination: `/auth?error=${encodeURIComponent(message)}`, permanent: false } };
    }
    return { redirect: { destination: next, permanent: false } };
  }

  return { redirect: { destination: '/auth', permanent: false } };
};

export default function AuthCallback() {
  return null;
}
