import { randomBytes } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';
import { hashToken } from '@/lib/clientProfile';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return;
  const { admin, user } = ctx;

  if (req.method === 'GET') {
    const { data: shares } = await admin.from('profile_shares').select('id, org_id, lang, views, created_at, expires_at, revoked_at')
      .eq('candidate_id', user.id).order('created_at', { ascending: false }).limit(50);
    const { data: claimed } = await admin.from('org_imported_candidates').select('organization_id, organizations(name)').eq('claimed_by', user.id).eq('status', 'claimed');
    const orgs = Array.from(new Map((claimed || []).map((c: any) => [c.organization_id, { id: c.organization_id, name: c.organizations?.name || '' }])).values());
    return res.status(200).json({ shares: shares || [], orgs });
  }

  if (req.method === 'POST') {
    const lang = req.body?.lang === 'fr' ? 'fr' : 'en';
    let orgId: number | null = null;
    if (req.body?.org_id !== undefined && req.body?.org_id !== null && req.body?.org_id !== '') {
      orgId = Number(req.body.org_id);
      const { data: ok } = await admin.from('org_imported_candidates').select('id').eq('claimed_by', user.id).eq('organization_id', orgId).eq('status', 'claimed').limit(1);
      if (!Number.isFinite(orgId) || !ok?.length) return res.status(403).json({ error: 'You can only brand a link with an organization that invited you.' });
    }
    const { count } = await admin.from('profile_shares').select('id', { count: 'exact', head: true }).eq('candidate_id', user.id).is('revoked_at', null);
    if ((count || 0) >= 20) return res.status(400).json({ error: 'You have too many active links. Revoke one first.' });
    const token = randomBytes(24).toString('hex');
    const { error } = await admin.from('profile_shares').insert({ candidate_id: user.id, token_hash: hashToken(token), org_id: orgId, lang });
    if (error) return res.status(500).json({ error: 'Could not create the link.' });
    return res.status(201).json({ path: `/share/${token}` });
  }

  if (req.method === 'DELETE') {
    const { error } = await admin.from('profile_shares').update({ revoked_at: new Date().toISOString() }).eq('id', String(req.query.id || '')).eq('candidate_id', user.id);
    return error ? res.status(500).json({ error: 'Could not revoke.' }) : res.status(200).json({ ok: true });
  }
  res.setHeader('Allow', 'GET, POST, DELETE');
  return res.status(405).end();
}
