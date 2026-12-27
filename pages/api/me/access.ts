import type { NextApiRequest, NextApiResponse } from 'next';
import { hasRecruiterAccess } from '@/lib/entitlements';
import { requireUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).end(); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).json({ recruiter: await hasRecruiterAccess(ctx.admin, ctx.user.id) });
}
