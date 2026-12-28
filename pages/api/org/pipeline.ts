import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';
import { DECISION_NEEDED } from '@/lib/jobs';

const STAGES = ['shortlist', 'applied', 'screening', 'interview', 'offer', 'hired', 'rejected'];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const orgId = Number(req.query.org ?? req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const readOnly = req.method === 'GET';
  const ctx = await requireOrgUser(req, res, orgId, readOnly ? ['owner', 'recruiter', 'viewer'] : ['owner', 'recruiter']);
  if (!ctx) return;
  const { admin, user } = ctx;

  const projectOk = async (projectId: number) => {
    const { data } = await admin.from('recruiter_projects').select('id').eq('id', projectId).eq('org_id', orgId).maybeSingle();
    return !!data;
  };

  if (readOnly) {
    const projectId = Number(req.query.project);
    if (!Number.isFinite(projectId) || !(await projectOk(projectId))) return res.status(404).json({ error: 'Project not found.' });
    const { data: rows } = await admin.from('project_pipeline').select('id, candidate_id, imported_id, job_id, stage, note, updated_at').eq('project_id', projectId).limit(500);
    const memberIds = (rows || []).map((r: any) => r.candidate_id).filter(Boolean);
    const importedIds = (rows || []).map((r: any) => r.imported_id).filter(Boolean);
    const [profs, imps] = await Promise.all([
      memberIds.length ? admin.from('profiles').select('id, full_name, headline').in('id', memberIds) : Promise.resolve({ data: [] as any[] }),
      importedIds.length ? admin.from('org_imported_candidates').select('id, full_name, headline, status').in('id', importedIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const { data: links } = memberIds.length ? await admin.from('org_member_links').select('user_id, status').eq('organization_id', orgId).in('user_id', memberIds) : { data: [] as any[] };
    const lm = new Map((links || []).map((l: any) => [l.user_id, l.status]));
    const pm = new Map((profs.data || []).map((p: any) => [p.id, p]));
    const im = new Map((imps.data || []).map((p: any) => [p.id, p]));
    return res.status(200).json({
      role: ctx.role,
      cards: (rows || []).map((r: any) => {
        const p: any = r.candidate_id ? pm.get(r.candidate_id) : im.get(r.imported_id);
        return { id: r.id, stage: r.stage, note: r.note, name: p?.full_name || 'Unknown', headline: p?.headline || null, kind: r.candidate_id ? 'member' : 'imported', candidate_id: r.candidate_id || null, job_id: r.job_id || null, link: r.candidate_id ? (lm.get(r.candidate_id) || 'none') : null, status: r.imported_id ? p?.status : null };
      }),
    });
  }

  if (req.method === 'POST') {
    const projectId = Number(req.body?.project_id);
    if (!Number.isFinite(projectId) || !(await projectOk(projectId))) return res.status(404).json({ error: 'Project not found.' });
    const row: any = { project_id: projectId, organization_id: orgId, stage: 'shortlist', added_by: user.id, updated_by: user.id };
    if (typeof req.body?.imported_id === 'string') {
      const { data: imp } = await admin.from('org_imported_candidates').select('id, status').eq('id', req.body.imported_id).eq('organization_id', orgId).maybeSingle();
      if (!imp || imp.status === 'declined') return res.status(404).json({ error: 'Imported person not found.' });
      row.imported_id = imp.id;
    } else if (typeof req.body?.candidate_ref === 'string') {
      const raw = req.body.candidate_ref.trim();
      const m = raw.match(UUID);
      let prof: { id: string } | null = null;
      if (m) {
        ({ data: prof } = await admin.from('profiles').select('id').eq('id', m[0]).maybeSingle());
      } else {
        // @username, bare username, or a profile link ending in a username
        const handle = raw.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()!.replace(/^@/, '').toLowerCase();
        if (!/^[a-z0-9._-]{2,64}$/.test(handle)) return res.status(400).json({ error: 'Paste a profile link, an @username or a profile id.' });
        ({ data: prof } = await admin.from('profiles').select('id').eq('username', handle).maybeSingle());
      }
      if (!prof) return res.status(404).json({ error: 'No member found for this link, @username or id.' });
      row.candidate_id = prof.id;
    } else return res.status(400).json({ error: 'Choose a person to add.' });
    const { error } = await admin.from('project_pipeline').insert(row);
    if (error) return res.status(error.code === '23505' ? 409 : 500).json({ error: error.code === '23505' ? 'Already on this board.' : 'Could not add.' });
    return res.status(201).json({ ok: true });
  }

  if (req.method === 'PATCH') {
    const patch: any = { updated_by: user.id, updated_at: new Date().toISOString() };
    if (req.body?.stage !== undefined) { if (!STAGES.includes(req.body.stage)) return res.status(400).json({ error: 'Invalid stage.' }); patch.stage = req.body.stage; }
    if (req.body?.note !== undefined) patch.note = String(req.body.note).slice(0, 1000) || null;
    const { data, error } = await admin.from('project_pipeline').update(patch).eq('id', String(req.body?.id || '')).eq('organization_id', orgId).select('id').maybeSingle();
    if (error?.message.includes('DECISION_NEEDED')) return res.status(409).json({ error: DECISION_NEEDED });
    if (error) return res.status(500).json({ error: 'Update failed.' });
    return data ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'Card not found.' });
  }

  if (req.method === 'DELETE') {
    const { error } = await admin.from('project_pipeline').delete().eq('id', String(req.query.id || '')).eq('organization_id', orgId);
    return error ? res.status(500).json({ error: 'Remove failed.' }) : res.status(200).json({ ok: true });
  }
  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return res.status(405).end();
}
