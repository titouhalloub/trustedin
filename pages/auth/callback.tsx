import type { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { claimAnswers } from '@/lib/claimAnswers';
import { NEXT_COOKIE, safeRedirectPath } from '@/lib/routes';

// OAuth return point. The code is exchanged on the server in one step, so the
// browser never has to detect it on the landing page (which could run the
// exchange twice and leave the visitor signed out).
export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const code = typeof ctx.query.code === 'string' ? ctx.query.code : null;
  const cookieNext = ctx.req.cookies?.[NEXT_COOKIE];
  const next = safeRedirectPath(ctx.query.next ?? cookieNext);

  if (code) {
    const supabase = createPagesServerClient(ctx);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // Logged so a failed sign-in can be traced in the runtime logs (message only, never the code).
      console.error('OAuth code exchange failed:', error.message);
      const hasVerifier = Object.keys(ctx.req.cookies || {}).some((name) => name.endsWith('-code-verifier'));
      const message = hasVerifier
        ? 'Sign-in failed. Please try again.'
        : 'Your sign-in session was lost, often because the sign-in was started on a different address or browser. Please open trustedin.xyz and try again.';
      return { redirect: { destination: `/auth?error=${encodeURIComponent(message)}`, permanent: false } };
    }
    // Answers given by email before this account existed. A failure must not stop the sign-in; the next one tries again.
    await claimAnswers(data?.user).catch((e) => console.error('Linking earlier answers failed:', e?.message));
    if (cookieNext) {
      const existing = ctx.res.getHeader('Set-Cookie');
      const cookies = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
      ctx.res.setHeader('Set-Cookie', [...cookies, `${NEXT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`]);
    }
    return { redirect: { destination: next, permanent: false } };
  }

  // The provider or an expired email link sends the reason back instead of a code.
  const reason = typeof ctx.query.error_description === 'string' ? ctx.query.error_description.slice(0, 200) : '';
  return { redirect: { destination: reason ? `/auth?error=${encodeURIComponent(reason)}` : '/auth', permanent: false } };
};

export default function AuthCallback() {
  return null;
}
