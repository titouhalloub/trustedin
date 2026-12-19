import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const { data: me } = await ctx.admin.from('profiles').select('role').eq('id', ctx.user.id).maybeSingle();
  if (me?.role !== 'admin') return res.status(403).json({ error: 'Admins only.' });

  if (req.method === 'GET') {
    const { data } = await ctx.admin.from('organizations').select('id, name, partner_status, created_at')
      .in('partner_status', ['requested', 'approved', 'rejected']).order('created_at', { ascending: false }).limit(200);
    return res.status(200).json(data || []);
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }
  const orgId = Number(req.body?.organization_id);
  const decision = req.body?.decision;
  if (!Number.isFinite(orgId) || !['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Invalid request.' });
  const { error } = await ctx.admin.from('organizations').update({ partner_status: decision }).eq('id', orgId);
  if (error) return res.status(500).json({ error: 'Update failed.' });
  return res.status(200).json({ ok: true });
}
