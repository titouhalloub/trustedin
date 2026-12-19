import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

const KINDS = ['language', 'skill', 'assessment', 'placement'];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const orgId = Number(req.query.org ?? req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });

  if (req.method === 'GET') {
    const ctx = await requireOrgUser(req, res, orgId, ['owner', 'recruiter', 'viewer']);
    if (!ctx) return;
    const { data: org } = await ctx.admin.from('organizations').select('partner_status').eq('id', orgId).maybeSingle();
    const { data: creds } = await ctx.admin.from('partner_credentials')
      .select('id, candidate_id, kind, title, level, detail, created_at').eq('partner_org_id', orgId).is('revoked_at', null).order('created_at', { ascending: false }).limit(500);
    const { data: claimed } = await ctx.admin.from('org_imported_candidates').select('id, full_name, claimed_by').eq('organization_id', orgId).eq('status', 'claimed');
    const names = new Map((claimed || []).map((c: any) => [c.claimed_by, c.full_name]));
    return res.status(200).json({
      partner_status: org?.partner_status || 'none',
      claimed: (claimed || []).map((c: any) => ({ id: c.id, full_name: c.full_name })),
      credentials: (creds || []).map((c: any) => ({ ...c, candidate_name: names.get(c.candidate_id) || 'Member', candidate_id: undefined })),
    });
  }

  const ctx = await requireOrgUser(req, res, orgId);
  if (!ctx) return;

  if (req.method === 'POST') {
    const { imported_id, kind, title, level, detail } = req.body || {};
    if (!KINDS.includes(kind) || typeof title !== 'string' || title.trim().length < 2 || typeof imported_id !== 'string')
      return res.status(400).json({ error: 'Choose a person, a type and a title.' });
    const { error } = await ctx.admin.rpc('issue_partner_credential', {
      p_org: orgId, p_imported: imported_id, p_kind: kind, p_title: title.slice(0, 120),
      p_level: typeof level === 'string' ? level.slice(0, 40) : null, p_detail: typeof detail === 'string' ? detail.slice(0, 500) : null, p_issuer: ctx.user.id,
    });
    if (error) {
      const m = error.message || '';
      if (m.includes('NOT_APPROVED_PARTNER')) return res.status(403).json({ error: 'Your organization is not an approved partner yet.' });
      if (m.includes('CANDIDATE_NOT_CLAIMED')) return res.status(409).json({ error: 'This person has not claimed their profile yet.' });
      if (m.includes('partner_credentials_active')) return res.status(409).json({ error: 'This credential already exists for this person.' });
      return res.status(500).json({ error: 'Could not issue the credential.' });
    }
    return res.status(201).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    const { data: cred } = await ctx.admin.from('partner_credentials').select('id, kind, candidate_id').eq('id', id).eq('partner_org_id', orgId).is('revoked_at', null).maybeSingle();
    if (!cred) return res.status(404).json({ error: 'Credential not found.' });
    await ctx.admin.from('partner_credentials').update({ revoked_at: new Date().toISOString() }).eq('id', id);
    if (cred.kind === 'placement') {
      const { count } = await ctx.admin.from('partner_credentials').select('id', { count: 'exact', head: true })
        .eq('partner_org_id', orgId).eq('candidate_id', cred.candidate_id).eq('kind', 'placement').is('revoked_at', null);
      if (!count) await ctx.admin.from('professional_verifications').delete().eq('candidate_id', cred.candidate_id).eq('channel', 'partner').eq('verifier_email', `partner:${orgId}`);
    }
    return res.status(200).json({ ok: true });
  }
  res.setHeader('Allow', 'GET, POST, DELETE');
  return res.status(405).end();
}
