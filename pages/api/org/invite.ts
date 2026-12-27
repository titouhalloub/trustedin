import { createHash, randomBytes } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireOrgUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';
import { INVITATION_VALID_DAYS } from '@/lib/professionalInvitations';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end(); }
  const orgId = Number(req.body?.organization_id);
  if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Missing organization.' });
  const ctx = await requireOrgUser(req, res, orgId);
  if (!ctx) return;

  const key = process.env.RESEND_API_KEY, from = process.env.TRUSTEDIN_FROM_EMAIL;
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  if (!key || !from || !base) return res.status(503).json({ error: 'Invitation email is not configured yet. Records stay saved; send invites once email is set up.' });

  if (!(await enforceRateLimit(ctx.admin, res, { action: 'org-invite', userId: ctx.user.id, max: 10, windowSeconds: 3600 }))) return;
  const { data: org } = await ctx.admin.from('organizations').select('name').eq('id', orgId).single();
  const ids: string[] | null = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 200) : null;
  let q = ctx.admin.from('org_imported_candidates').select('id, email, full_name').eq('organization_id', orgId).in('status', ['pending', 'invited']).limit(200);
  if (ids) q = q.in('id', ids);
  const { data: rows } = await q;
  const orgName = org?.name || 'a recruiting team';
  let sent = 0, failed = 0;
  for (const r of rows || []) {
    const token = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(token).digest('hex');
    const link = `${base}/claim-profile?token=${token}`;
    const html = `<p>Hello ${esc(r.full_name)},</p><p><strong>${esc(orgName)}</strong> added you to their talent list on TrustedIn. Nothing about you is visible to anyone else until you accept.</p><p><a href="${link}">Review and claim your profile</a></p><p>The link is valid for ${INVITATION_VALID_DAYS} days. If you do not know ${esc(orgName)}, ignore this email or decline from the same page and your details are deleted.</p>`;
    const resp = await fetch('https://api.resend.com/emails', {
      signal: AbortSignal.timeout(15000),
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: r.email, subject: `${orgName} invited you to claim your TrustedIn profile`, html, text: `Hello ${r.full_name},\n\n${orgName} added you to their talent list on TrustedIn. Nothing about you is visible to anyone else until you accept.\n\nReview and claim your profile: ${link}\n\nThe link is valid for ${INVITATION_VALID_DAYS} days. If you do not know ${orgName}, ignore this email or decline from the same page and your details are deleted.` }),
    }).catch(() => null);
    if (!resp || !resp.ok) { failed++; continue; }
    await ctx.admin.from('org_imported_candidates').update({
      status: 'invited', invite_token_hash: hash, invited_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + INVITATION_VALID_DAYS * 86400000).toISOString(),
    }).eq('id', r.id);
    sent++;
  }
  return res.status(200).json({ sent, failed });
}
