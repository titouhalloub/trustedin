import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Active "assessed by" credentials of a profile, for any signed-in viewer. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const id = String(req.query.id || '');
  if (!UUID.test(id)) return res.status(400).json({ error: 'Invalid profile.' });
  const { data } = await ctx.admin.from('partner_credentials').select('kind, title, level, organizations(name)')
    .eq('candidate_id', id).is('revoked_at', null).order('created_at', { ascending: false }).limit(20);
  return res.json((data || []).map((c: any) => ({ kind: c.kind, title: c.title, level: c.level, org: c.organizations?.name || '' })));
}
