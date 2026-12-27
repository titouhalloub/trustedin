import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin } from '@/lib/orgAccess';
import { reviewSubmission } from '@/lib/verificationReview';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  try {
    if (req.method === 'GET') {
      // Didit sessions are decided by Didit, so only uploaded documents are listed for review.
      const { data, error } = await ctx.admin.from('verification_submissions')
        .select('id, created_at, verification_type, target_entity_id, document_url, user_id, profiles (full_name, username)')
        .eq('status', 'pending').not('document_url', 'is', null)
        .order('created_at', { ascending: true }).limit(200);
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    const { action, submission_id, notes } = req.body || {};
    if (!submission_id || !['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'A submission and an action (approve or reject) are required.' });
    }
    const result = await reviewSubmission(ctx.admin, {
      submissionId: String(submission_id), decision: action === 'approve' ? 'approved' : 'rejected', notes, reviewerId: ctx.user.id,
    });
    return res.status(result.status).json(result.body);
  } catch (error: any) {
    console.error('API /admin/verifications error:', error?.message);
    return res.status(500).json({ error: 'The request could not be completed.' });
  }
}
