import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

/** Org side: ask an existing member (already on one of our boards) to link with this organization. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const orgId = Number(req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const ctx = await requireOrgUser(req, res, orgId);
  if (!ctx) return;
  const candidate = req.body?.candidate_id;
  if (typeof candidate !== 'string') return res.status(400).json({ error: 'Missing person.' });
  const { count } = await ctx.admin.from('project_pipeline').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('candidate_id', candidate);
  if (!count) return res.status(404).json({ error: 'This person is not on your boards.' });
  const { data: existing } = await ctx.admin.from('org_member_links').select('status').eq('organization_id', orgId).eq('user_id', candidate).maybeSingle();
  if (existing?.status === 'accepted') return res.status(409).json({ error: 'Already linked.' });
  if (existing?.status === 'pending') return res.status(409).json({ error: 'Request already sent.' });
  if (existing?.status === 'declined') return res.status(409).json({ error: 'This person declined to link with your organization.' });
  const { error } = await ctx.admin.from('org_member_links').insert({ organization_id: orgId, user_id: candidate, requested_by: ctx.user.id });
  return error ? res.status(500).json({ error: 'Could not send the request.' }) : res.status(201).json({ ok: true });
}
