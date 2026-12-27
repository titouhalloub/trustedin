import type { NextApiRequest, NextApiResponse } from 'next';
import { requireUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';
import { applyIdentityOutcome, IDENTITY_TYPES, SUBMISSION_TYPES } from '@/lib/verificationReview';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;

  const { verification_type, document_url, target_entity_id } = req.body || {};
  if (!SUBMISSION_TYPES.includes(verification_type)) return res.status(400).json({ error: 'Unknown verification type.' });
  // Uploads go to a folder named after the member, so nobody can submit another member's document.
  if (typeof document_url !== 'string' || !document_url.startsWith(`${user.id}/`) || document_url.includes('..') || document_url.length > 300) {
    return res.status(400).json({ error: 'Upload your document first.' });
  }
  if (!(await enforceRateLimit(admin, res, { action: 'verification-submit', userId: user.id, max: 10, windowSeconds: 86400 }))) return;

  try {
    const { data: submission, error } = await admin.from('verification_submissions')
      .insert({ user_id: user.id, verification_type, document_url, status: 'pending', target_entity_id: target_entity_id ?? null })
      .select().single();
    if (error) throw error;
    if (IDENTITY_TYPES.includes(verification_type)) await applyIdentityOutcome(admin, submission, 'pending');
    return res.status(200).json({ message: 'Submission successful', submission });
  } catch (error: any) {
    console.error('API /verifications/submit error:', error?.message);
    return res.status(500).json({ error: 'Your document could not be submitted. Please try again.' });
  }
}
