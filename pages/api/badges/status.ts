import type { NextApiRequest, NextApiResponse } from 'next';
import { getBaseUrl } from '@/lib/baseUrl';
import { signingKey, statusJwt } from '@/lib/moat/badge';
import { all } from '@/lib/platform/server';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

/** The public list of withdrawn badges: numbers only, nobody's name. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  const list = Number(req.query.list ?? 0);
  if (!Number.isInteger(list) || list < 0 || list > 1000) return res.status(404).json({ error: 'Not found.' });
  try {
    const key = signingKey();
    if (!key) return res.status(503).json({ error: 'Badges are not switched on yet.' });
    const admin = createSupabaseAdminClient();
    const withdrawn = await all<any>(() => admin.rpc('withdrawn_badges'));
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300'); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Content-Type', 'application/vc+jwt');
    return res.status(200).send(statusJwt(withdrawn.map((row) => Number(row?.withdrawn_badges ?? row)), list, key, getBaseUrl()));
  } catch (error: any) { console.error('Badge list failed:', error?.message); return res.status(503).json({ error: 'The list is not available. Please try again.' }); }
}
