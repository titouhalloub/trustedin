import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { runScoringAgent } from '@/lib/scoringAgent';

export const config = { maxDuration: 60 };

// Runs the Trust Score agent. Allowed for a scheduled call carrying CRON_SECRET, or for an admin
// signed in. The agent can only write reports and proposals; it can never publish.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).end('Method Not Allowed');
  }

  const secret = process.env.CRON_SECRET;
  const bearer = (req.headers.authorization || '').replace(/^Bearer /i, '');
  let allowed = !!secret && bearer === secret;

  if (!allowed && req.method === 'POST') {
    const supabase = createPagesServerClient({ req, res });
    const { data } = await supabase.rpc('is_scoring_admin');
    allowed = data === true;
  }
  if (!allowed) return res.status(403).json({ error: 'Not allowed' });

  const result = await runScoringAgent();
  return res.status(result.ok ? 200 : 500).json(result);
}
