import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema } from '@/lib/apiHelpers';
import { requireAdmin } from '@/lib/orgAccess';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

export const config = { maxDuration: 60 };

const BATCH = 100;
const TIME_LIMIT_MS = 45_000;

/** Recalculates outdated Trust Scores in batches: daily with CRON_SECRET, or when an admin publishes a new configuration. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  if (req.method === 'GET') {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  } else if (!(await requireAdmin(req, res))) return;

  const admin = createSupabaseAdminClient();
  const startedAt = Date.now();
  let refreshed = 0;
  const failed: string[] = [];
  while (Date.now() - startedAt < TIME_LIMIT_MS) {
    const { data, error } = await admin.rpc('refresh_stale_trust_scores', { p_limit: BATCH, p_skip: failed });
    if (error) {
      console.error('Trust Score refresh failed:', error.message);
      const missing = isMissingSchema(error);
      return res.status(missing ? 503 : 500).json({ error: missing ? 'The database update for score refresh is not installed yet.' : 'Scores could not be refreshed.', refreshed });
    }
    const batch = data as { done: number; failed: string[] };
    refreshed += batch.done;
    failed.push(...batch.failed);
    if (batch.done + batch.failed.length < BATCH) {
      if (failed.length) console.error('Trust Score could not be calculated for', failed.length, 'members, first:', failed.slice(0, 5).join(', '));
      return res.status(200).json({ refreshed, failed: failed.length, finished: true });
    }
  }
  return res.status(200).json({ refreshed, failed: failed.length, finished: false });
}
