import type { NextApiRequest, NextApiResponse } from 'next';
import { requireUser } from '@/lib/orgAccess';
import { decryptToken } from '@/lib/tokenCrypto';

/** Withdraws TrustedIn's access at GitHub too, so an old token stops working. Best effort. */
async function revokeGrant(token: string) {
  const id = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID, secret = process.env.GITHUB_CLIENT_SECRET;
  if (!id || !secret) return;
  const response = await fetch(`https://api.github.com/applications/${encodeURIComponent(id)}/grant`, {
    method: 'DELETE',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) console.error('GitHub grant was not withdrawn. Status:', response?.status ?? 'no answer');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end('Method Not Allowed');
  }
  const ctx = await requireUser(req, res);
  if (!ctx) return;

  const { data: stored } = await ctx.admin.from('github_profiles').select('token').eq('id', ctx.user.id).maybeSingle();
  const token = decryptToken(stored?.token);
  if (token) await revokeGrant(token);

  const { error: deleteError } = await ctx.admin.from('github_profiles').delete().eq('id', ctx.user.id);
  const { error: profileError } = await ctx.admin.from('profiles').update({ github_username: null }).eq('id', ctx.user.id);
  if (deleteError || profileError) {
    console.error('GitHub disconnect failed:', (deleteError || profileError)?.message);
    return res.redirect(303, '/profile/edit?error=gh_disconnect_failed');
  }
  // 303 so the browser opens the page with GET after the form post.
  return res.redirect(303, '/profile/edit?gh_disconnected=1');
}
