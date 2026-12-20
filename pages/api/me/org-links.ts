import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

/** Member side: see and answer organization link requests addressed to me. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;

  if (req.method === 'GET') {
    const { data: rows } = await admin.from('org_member_links').select('organization_id, status, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
    const ids = (rows || []).map((r: any) => r.organization_id);
    const { data: orgs } = ids.length ? await admin.from('organizations').select('id, name, partner_status').in('id', ids) : { data: [] as any[] };
    const om = new Map((orgs || []).map((o: any) => [o.id, o]));
    return res.json((rows || []).map((r: any) => ({ organization_id: r.organization_id, status: r.status, created_at: r.created_at, org_name: (om.get(r.organization_id) as any)?.name || 'Organization', partner: (om.get(r.organization_id) as any)?.partner_status === 'approved' })));
  }

  if (req.method === 'POST') {
    const orgId = Number(req.body?.organization_id);
    const decision = req.body?.decision;
    if (!Number.isFinite(orgId) || !['accepted', 'declined'].includes(decision)) return res.status(400).json({ error: 'Invalid request.' });
    const { data: cur } = await admin.from('org_member_links').select('status').eq('organization_id', orgId).eq('user_id', user.id).maybeSingle();
    if (!cur) return res.status(404).json({ error: 'Request not found.' });
    const { error } = await admin.from('org_member_links').update({ status: decision, responded_at: new Date().toISOString() }).eq('organization_id', orgId).eq('user_id', user.id);
    return error ? res.status(500).json({ error: 'Could not save your answer.' }) : res.json({ ok: true });
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).end();
}
