import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin } from '@/lib/orgAccess';
import { reviewSubmission } from '@/lib/verificationReview';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  const submissionId = req.body?.submission_id;
  if (!submissionId) return res.status(400).json({ error: 'Missing submission_id' });
  try {
    const result = await reviewSubmission(ctx.admin, { submissionId: String(submissionId), decision: 'approved', notes: req.body?.notes, reviewerId: ctx.user.id });
    return res.status(result.status).json(result.body);
  } catch (error: any) {
    console.error('Verification review failed:', error?.message);
    return res.status(500).json({ error: 'The decision could not be saved.' });
  }
}
