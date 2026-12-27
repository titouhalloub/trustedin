import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { requireUser } from '@/lib/orgAccess';
import { PAID_PLAN_NAMES } from '@/lib/plans';
import { enforceRateLimit } from '@/lib/rateLimit';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  const plan_name = req.body?.plan_name;
  if (!PAID_PLAN_NAMES.includes(plan_name)) return res.status(400).json({ error: 'Unknown plan.' });
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  if (!(await enforceRateLimit(ctx.admin, res, { action: 'start-trial', userId: ctx.user.id, max: 5, windowSeconds: 86400 }))) return;

  // The database function decides whether this member may still start a trial.
  const { error } = await createPagesServerClient({ req, res }).rpc('start_user_trial', { plan_name });
  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json({ message: 'Trial started successfully!' });
}
