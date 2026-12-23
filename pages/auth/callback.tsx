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
      return { redirect: { destination: `/auth?error=${encodeURIComponent('Sign-in failed. Please try again.')}`, permanent: false } };
    }
    return { redirect: { destination: next, permanent: false } };
  }

  return { redirect: { destination: '/auth', permanent: false } };
};

export default function AuthCallback() {
  return null;
}
