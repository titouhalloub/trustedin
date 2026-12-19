import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const orgId = Number(req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const ctx = await requireOrgUser(req, res, orgId, ['owner']);
  if (!ctx) return;
  const { data, error } = await ctx.admin.from('organizations').update({ partner_status: 'requested' })
    .eq('id', orgId).in('partner_status', ['none', 'rejected']).select('id').maybeSingle();
  if (error) return res.status(500).json({ error: 'Could not send the request.' });
  if (!data) return res.status(409).json({ error: 'A request is already pending or approved.' });
  return res.status(200).json({ ok: true });
}
