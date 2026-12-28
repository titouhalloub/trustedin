import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema } from '@/lib/apiHelpers';
import { processEvents } from '@/lib/platform/server';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

export const config = { maxDuration: 60 };

/** Works through waiting events (new proof, published jobs, hires). Safe to run twice at the same time. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  const admin = createSupabaseAdminClient(); const until = Date.now() + 40_000; const total = { done: 0, failed: 0 };
  try {
    while (Date.now() < until) {
      const batch = await processEvents(admin, 25);
      total.done += batch.done; total.failed += batch.failed;
      if (batch.done + batch.failed < 25) break;
    }
    return res.status(200).json(total);
  } catch (error: any) {
    console.error('Event worker stopped:', error?.message);
    return res.status(isMissingSchema(error) ? 503 : 500).json({ error: 'Events could not be processed.', ...total });
  }
}
