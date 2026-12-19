import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
  if (name.length < 2) return res.status(400).json({ error: 'Enter your organization name.' });
  const { count } = await ctx.admin.from('organizations').select('id', { count: 'exact', head: true }).eq('admin_id', ctx.user.id);
  if ((count || 0) >= 3) return res.status(400).json({ error: 'You already own the maximum number of organizations.' });
  const { data: org, error } = await ctx.admin.from('organizations').insert({ name, admin_id: ctx.user.id }).select('id, name').single();
  if (error || !org) return res.status(500).json({ error: 'Could not create the organization.' });
  const { error: mErr } = await ctx.admin.from('user_organizations').insert({ user_id: ctx.user.id, organization_id: org.id, status: 'approved', role: 'owner' });
  if (mErr) return res.status(500).json({ error: 'Organization created but membership failed.' });
  return res.status(201).json(org);
}
