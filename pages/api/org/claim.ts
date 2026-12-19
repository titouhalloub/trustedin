import { createHash } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

// GET ?token= -> who invited you (no personal data of others). POST {token, action:'accept'|'decline'}.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const token = String(req.method === 'GET' ? req.query.token || '' : req.body?.token || '');
  if (token.length < 32) return res.status(400).json({ error: 'Invalid link.' });
  const admin = createSupabaseAdminClient();
  const hash = createHash('sha256').update(token).digest('hex');
  const { data: rec } = await admin.from('org_imported_candidates')
    .select('id, status, full_name, email, expires_at, organizations(name)').eq('invite_token_hash', hash).maybeSingle();
  if (!rec || rec.status !== 'invited' || !rec.expires_at || new Date(rec.expires_at) < new Date())
    return res.status(404).json({ error: 'This invitation is no longer valid.' });
  const orgName = (rec as any).organizations?.name || 'A recruiting team';

  if (req.method === 'GET') return res.status(200).json({ organization: orgName, full_name: rec.full_name });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }

  if (req.body?.action === 'decline') {
    await admin.from('org_imported_candidates').update({
      status: 'declined', invite_token_hash: null, email: `deleted+${rec.id}@invalid.local`, full_name: 'Declined',
      headline: null, location: null, skills: [], languages: [], years_experience: null,
    }).eq('id', rec.id);
    return res.status(200).json({ ok: true });
  }

  const supabase = createPagesServerClient({ req, res });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return res.status(401).json({ error: 'Sign in or create an account first.' });
  if ((user.email || '').toLowerCase() !== String(rec.email).toLowerCase())
    return res.status(403).json({ error: 'Sign in with the email address that received the invitation.' });
  await admin.from('org_imported_candidates').update({
    status: 'claimed', claimed_by: user.id, claimed_at: new Date().toISOString(), invite_token_hash: null,
  }).eq('id', rec.id);
  return res.status(200).json({ ok: true, organization: orgName });
}
