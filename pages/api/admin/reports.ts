import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema, isUuid } from '@/lib/apiHelpers';
import { requireAdmin } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'PATCH') { res.setHeader('Allow', 'GET, PATCH'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  const { admin, user } = ctx;

  if (req.method === 'PATCH') {
    const { id, status } = req.body || {};
    if (!isUuid(id) || !['resolved', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Invalid report or status.' });
    const { data, error } = await admin.from('content_reports')
      .update({ status, decided_by: user.id, decided_at: new Date().toISOString() }).eq('id', id).eq('status', 'open').select('id');
    if (error) return res.status(500).json({ error: 'The report could not be updated.' });
    return data.length ? res.status(200).json({ ok: true }) : res.status(409).json({ error: 'This report was already handled.' });
  }

  const [reports, deletions] = await Promise.all([
    admin.from('content_reports').select('id, target_type, target_id, reason, details, created_at, reporter:profiles(id, full_name)')
      .eq('status', 'open').order('created_at').limit(200),
    admin.from('account_deletion_requests').select('user_id, reason, requested_at, profile:profiles(full_name)').order('requested_at').limit(200),
  ]);
  const error = reports.error || deletions.error;
  if (isMissingSchema(error)) return res.status(503).json({ error: 'The database update for reports is not installed yet.' });
  if (error) {
    console.error('Reports could not be loaded:', error.message);
    return res.status(500).json({ error: 'The reports could not be loaded.' });
  }
  return res.status(200).json({ reports: reports.data, deletions: deletions.data });
}
