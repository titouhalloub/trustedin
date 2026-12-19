import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ASSIGNABLE = ['recruiter', 'viewer'];

async function resolveProfile(admin: any, raw: string): Promise<string | null> {
  const ref = raw.trim();
  const m = ref.match(UUID);
  if (m) {
    const { data } = await admin.from('profiles').select('id').eq('id', m[0]).maybeSingle();
    return data?.id ?? null;
  }
  const handle = ref.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()!.replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._-]{2,64}$/.test(handle)) return null;
  const { data } = await admin.from('profiles').select('id').eq('username', handle).maybeSingle();
  return data?.id ?? null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const orgId = Number(req.query.org ?? req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const readOnly = req.method === 'GET';
  const ctx = await requireOrgUser(req, res, orgId, readOnly ? ['owner', 'recruiter', 'viewer'] : ['owner']);
  if (!ctx) return;
  const { user, admin } = ctx;

  if (req.method === 'GET') {
    const { data: rows } = await admin.from('user_organizations').select('user_id, role, status, created_at').eq('organization_id', orgId).limit(200);
    const ids = (rows || []).map((r: any) => r.user_id);
    const { data: profs } = ids.length ? await admin.from('profiles').select('id, full_name, username, headline').in('id', ids) : { data: [] as any[] };
    const pm = new Map((profs || []).map((p: any) => [p.id, p]));
    return res.json((rows || []).map((r: any) => {
      const p: any = pm.get(r.user_id);
      return { user_id: r.user_id, role: r.role, status: r.status, name: p?.full_name || 'Unknown', username: p?.username || null, headline: p?.headline || null, you: r.user_id === user.id };
    }));
  }

  if (req.method === 'POST') {
    const role = req.body?.role;
    if (!ASSIGNABLE.includes(role)) return res.status(400).json({ error: 'Role must be recruiter or viewer.' });
    if (typeof req.body?.ref !== 'string') return res.status(400).json({ error: 'Enter a profile link, @username or id.' });
    const target = await resolveProfile(admin, req.body.ref);
    if (!target) return res.status(404).json({ error: 'No member found for this link, @username or id.' });
    const { data: existing } = await admin.from('user_organizations').select('status, role').eq('user_id', target).eq('organization_id', orgId).maybeSingle();
    if (existing?.status === 'approved') return res.status(409).json({ error: 'Already a member of this organization.' });
    const { error } = await admin.from('user_organizations').upsert({ user_id: target, organization_id: orgId, status: 'approved', role }, { onConflict: 'user_id,organization_id' });
    if (error) return res.status(500).json({ error: 'Could not add this person.' });
    return res.status(201).json({ ok: true });
  }

  const target = req.body?.user_id;
  if (typeof target !== 'string') return res.status(400).json({ error: 'Missing member.' });
  const { data: row } = await admin.from('user_organizations').select('role').eq('user_id', target).eq('organization_id', orgId).maybeSingle();
  if (!row) return res.status(404).json({ error: 'Member not found.' });
  if (row.role === 'owner') return res.status(400).json({ error: 'The owner cannot be changed or removed here.' });

  if (req.method === 'PATCH') {
    if (!ASSIGNABLE.includes(req.body?.role)) return res.status(400).json({ error: 'Role must be recruiter or viewer.' });
    const { error } = await admin.from('user_organizations').update({ role: req.body.role }).eq('user_id', target).eq('organization_id', orgId);
    return error ? res.status(500).json({ error: 'Could not change the role.' }) : res.json({ ok: true });
  }
  if (req.method === 'DELETE') {
    const { error } = await admin.from('user_organizations').delete().eq('user_id', target).eq('organization_id', orgId);
    return error ? res.status(500).json({ error: 'Could not remove this person.' }) : res.json({ ok: true });
  }
  return res.status(405).end();
}
