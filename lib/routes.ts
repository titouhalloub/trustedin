// Which pages can be opened without an account, and where to go after signing in.
// Patterns are Next.js route patterns (router.pathname) and are compared exactly, so opening
// "/papo/[username]/[slug]" to the public does not also open "/papo/dashboard".

/** Sign-in pages: a visitor who is already signed in is sent on to the app. */
export const AUTH_ROUTES = ['/', '/auth', '/login', '/signup'];

/** Pages anyone can open, signed in or not. */
export const PUBLIC_ROUTES = [
  '/subscriptions',
  '/privacy',
  '/terms',
  '/contact',
  '/auth/callback',
  '/auth/reset-password',
  '/professional-verification/accept',
  '/claim-profile',
  '/share/[token]',
  '/proof/[token]',
  '/employers/[id]/facts',
  '/papo/[username]/[slug]',
  '/404',
  '/500',
  '/_error',
];

/** Pages that draw their own layout, so the main menu is left out. */
export const NO_NAV_ROUTES = [...AUTH_ROUTES, ...PUBLIC_ROUTES.filter((route) => route !== '/papo/[username]/[slug]')];

export const isAuthRoute = (pathname: string) => AUTH_ROUTES.includes(pathname);
export const isPublicRoute = (pathname: string) => AUTH_ROUTES.includes(pathname) || PUBLIC_ROUTES.includes(pathname);

export const DEFAULT_SIGNED_IN_PATH = '/feed';

/**
 * Returns the path only if it stays on this site, otherwise the fallback.
 * Rejects absolute URLs, "//host", "/\host" (browsers read "\" as "/") and control characters.
 */
export function safeRedirectPath(value: unknown, fallback = DEFAULT_SIGNED_IN_PATH): string {
  if (typeof value !== 'string' || value.length > 2048) return fallback;
  if (!value.startsWith('/') || value.startsWith('//')) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, 'https://internal.invalid');
    if (url.origin !== 'https://internal.invalid') return fallback;
    // Sending someone back to a sign-in page would loop.
    if (isAuthRoute(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/**
 * Remembers where to go after a sign-in that leaves the site (Google, LinkedIn, email links).
 * A cookie is used instead of a query parameter on the callback URL because Supabase only allows
 * the exact callback URLs on its list, and falls back to the site URL for anything else.
 */
export const NEXT_COOKIE = 'ti_next';

export function rememberNextPath(path: string | null) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = path
    ? `${NEXT_COOKIE}=${encodeURIComponent(path)}; Path=/; Max-Age=3600; SameSite=Lax${secure}`
    : `${NEXT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
