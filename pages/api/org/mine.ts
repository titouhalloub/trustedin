import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const { data } = await ctx.admin
    .from('user_organizations')
    .select('role, organizations(id, name, partner_status, customer_status)')
    .eq('user_id', ctx.user.id)
    .in('status', ['approved', 'active']);

  return res.status(200).json((data || []).map((r: any) => ({
    id: r.organizations?.id,
    name: r.organizations?.name,
    role: r.role,
    partner_status: r.organizations?.partner_status || 'none',
    customer_status: r.organizations?.customer_status || 'none',
  })).filter((o) => o.id));
}
