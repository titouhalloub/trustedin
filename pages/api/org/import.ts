import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

const list = (v: any): string[] =>
  (typeof v === 'string' ? v.split(/[,;|]/) : Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 25);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const orgId = Number(req.query.org ?? req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });

  if (req.method === 'GET') {
    const ctx = await requireOrgUser(req, res, orgId, ['owner', 'recruiter', 'viewer']);
    if (!ctx) return;
    const { data } = await ctx.admin.from('org_imported_candidates')
      .select('id, email, full_name, headline, location, skills, languages, years_experience, status, invited_at, claimed_at, created_at')
      .eq('organization_id', orgId).order('created_at', { ascending: false }).limit(1000);
    return res.status(200).json(data || []);
  }

  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }
  const ctx = await requireOrgUser(req, res, orgId);
  if (!ctx) return;

  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 500) : [];
  if (!rows.length) return res.status(400).json({ error: 'No rows to import.' });
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seen = new Set<string>();
  const valid: any[] = [];
  const skipped: { row: number; reason: string }[] = [];
  rows.forEach((r: any, i: number) => {
    const email = String(r?.email || '').trim().toLowerCase();
    const full_name = String(r?.full_name || r?.name || '').trim().slice(0, 120);
    if (!emailRe.test(email)) return skipped.push({ row: i + 1, reason: 'invalid email' });
    if (!full_name) return skipped.push({ row: i + 1, reason: 'missing name' });
    if (seen.has(email)) return skipped.push({ row: i + 1, reason: 'duplicate in file' });
    seen.add(email);
    const years = Number(r?.years_experience ?? r?.years);
    valid.push({
      organization_id: orgId, imported_by: ctx.user.id, email, full_name,
      headline: String(r?.headline || r?.title || '').trim().slice(0, 160) || null,
      location: String(r?.location || '').trim().slice(0, 120) || null,
      skills: list(r?.skills), languages: list(r?.languages),
      years_experience: Number.isFinite(years) ? Math.min(60, Math.max(0, Math.round(years))) : null,
    });
  });
  if (!valid.length) return res.status(400).json({ error: 'No valid rows.', skipped });

  const { data: existing } = await ctx.admin.from('org_imported_candidates').select('email').eq('organization_id', orgId).in('email', valid.map((v) => v.email));
  const have = new Set((existing || []).map((e: any) => String(e.email).toLowerCase()));
  const fresh = valid.filter((v) => !have.has(v.email));
  valid.filter((v) => have.has(v.email)).forEach((v) => skipped.push({ row: 0, reason: `already imported: ${v.email}` }));
  if (fresh.length) {
    const { error } = await ctx.admin.from('org_imported_candidates').insert(fresh);
    if (error) return res.status(500).json({ error: 'Import failed.' });
  }
  return res.status(201).json({ imported: fresh.length, skipped });
}
