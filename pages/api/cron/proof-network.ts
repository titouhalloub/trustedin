import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema } from '@/lib/apiHelpers';
import { notify, rows } from '@/lib/platform/server';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { removeIdentityDocument } from '@/lib/verificationReview';

export const config = { maxDuration: 60 };

/** Once a day: opens the check-ins that are due and closes partner requests nobody answered for 60 days, and removes identity files that are still there after a decision. Safe to run twice. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method Not Allowed' }); }
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const admin = createSupabaseAdminClient();
    const opened = await rows<{ side: string; notify: string | null }[]>(admin.rpc('open_follow_ups'));
    for (const row of opened) if (row.notify) await notify(admin, row.notify, row.side === 'employee' ? 'after_hire' : 'after_hire_employer', null);
    const old = await rows<any[]>(admin.from('partner_requests').update({ status: 'expired', decided_at: new Date().toISOString() }).eq('status', 'waiting').lt('created_at', new Date(Date.now() - 60 * 86400000).toISOString()).select('person_id'));
    for (const row of old) await notify(admin, row.person_id, 'proof_answer', null);
    const files = await rows<any[]>(admin.from('verification_submissions').select('id, document_url').eq('remove_document', true).not('document_url', 'is', null).limit(100));
    for (const file of files) await removeIdentityDocument(admin, file);
    return res.status(200).json({ opened: opened.length, closed: old.length, files: files.length });
  } catch (error: any) {
    console.error('Proof network job stopped:', error?.message);
    return res.status(isMissingSchema(error) ? 503 : 500).json({ error: 'The job stopped. See the log.' });
  }
}
