import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema } from '@/lib/apiHelpers';
import { requireUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';
import { REPORT_REASONS, REPORT_TARGETS } from '@/lib/safety';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const { targetType, reason } = req.body || {};
  const targetId = String(req.body?.targetId ?? '').trim();
  const details = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 1000) : '';
  if (!REPORT_TARGETS.includes(targetType) || !targetId || targetId.length > 100 || !REPORT_REASONS.some((r) => r.value === reason)) {
    return res.status(400).json({ error: 'Choose a reason for the report.' });
  }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  if (!(await enforceRateLimit(ctx.admin, res, { action: 'report', userId: ctx.user.id, max: 20, windowSeconds: 86400 }))) return;

  const { error } = await ctx.admin.from('content_reports')
    .insert({ reporter_id: ctx.user.id, target_type: targetType, target_id: targetId, reason, details: details || null });
  if (isMissingSchema(error)) return res.status(503).json({ error: 'Reporting is not available yet. Please use the contact page.' });
  // 23505: this member already has an open report about the same thing.
  if (error && error.code !== '23505') {
    console.error('Report could not be saved:', error.message);
    return res.status(500).json({ error: 'Your report could not be sent. Please try again.' });
  }
  return res.status(201).json({ ok: true });
}
