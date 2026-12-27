import type { NextApiRequest, NextApiResponse } from 'next';
import { listSubscriptionProfiles } from '@/lib/adminLists';
import { requireAdmin } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  try {
    return res.status(200).json(await listSubscriptionProfiles(ctx.admin));
  } catch (error: any) {
    console.error('API /admin/subscriptions error:', error?.message);
    return res.status(500).json({ error: 'The subscriptions could not be loaded.' });
  }
}
