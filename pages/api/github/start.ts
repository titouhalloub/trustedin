import type { NextApiRequest, NextApiResponse } from 'next';
import { serialize } from 'cookie';
import { randomBytes } from 'crypto';
import { appendCookie } from '@/lib/apiHelpers';
import { getBaseUrl } from '@/lib/baseUrl';

// Only the public profile is read. "repo" would also grant write access to private repositories.
const SCOPE = 'read:user';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const clientId = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID;
  if (!clientId) {
    console.error('Missing NEXT_PUBLIC_GITHUB_CLIENT_ID environment variable.');
    return res.status(500).send('Configuration error: GitHub Client ID is not set on the server.');
  }

  // A random value kept in a cookie proves that the answer from GitHub belongs to this browser.
  const state = randomBytes(16).toString('hex');
  appendCookie(res, serialize('github_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 15,
  }));

  const params = new URLSearchParams({
    client_id: clientId,
    scope: SCOPE,
    redirect_uri: `${getBaseUrl()}/api/github/callback`,
    state,
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
}
