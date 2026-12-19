import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const orgId = Number(req.query.org ?? req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });

  if (req.method === 'GET') {
    const ctx = await requireOrgUser(req, res, orgId, ['owner', 'recruiter', 'viewer']);
    if (!ctx) return;
    const { data } = await ctx.admin.from('recruiter_projects').select('id, name, status, created_at').eq('org_id', orgId).order('created_at', { ascending: false }).limit(100);
    return res.status(200).json({ role: ctx.role, projects: data || [] });
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }
  const ctx = await requireOrgUser(req, res, orgId);
  if (!ctx) return;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
  if (name.length < 2) return res.status(400).json({ error: 'Enter a project name.' });
  const { data, error } = await ctx.admin.from('recruiter_projects')
    .insert({ recruiter_id: ctx.user.id, name, status: 'active', org_id: orgId }).select('id, name, status').single();
  if (error) return res.status(500).json({ error: 'Could not create the project.' });
  return res.status(201).json(data);
}
