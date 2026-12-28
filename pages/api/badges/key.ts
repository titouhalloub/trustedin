import type { NextApiRequest, NextApiResponse } from 'next';
import { getBaseUrl } from '@/lib/baseUrl';
import { publicKey, signingKey } from '@/lib/moat/badge';

/** The public key that anyone can check a badge with. */
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  try {
    const key = signingKey();
    if (!key) return res.status(503).json({ error: 'Badges are not switched on yet.' });
    res.setHeader('Cache-Control', 'public, max-age=3600'); res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json(publicKey(key, getBaseUrl()));
  } catch (error: any) { console.error('Badge key failed:', error?.message); return res.status(503).json({ error: 'Badges are not switched on yet.' }); }
}
