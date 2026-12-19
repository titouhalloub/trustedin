import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const orgId = Number(req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const ctx = await requireOrgUser(req, res, orgId, ['owner']);
  if (!ctx) return;
  const email = typeof req.body?.contact_email === 'string' ? req.body.contact_email.trim().toLowerCase() : '';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid contact email.' });
  const { error } = await ctx.admin.from('organizations').update({ contact_email: email || null }).eq('id', orgId);
  return error ? res.status(500).json({ error: 'Could not save.' }) : res.status(200).json({ ok: true });
}
