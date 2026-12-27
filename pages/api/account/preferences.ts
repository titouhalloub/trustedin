import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema } from '@/lib/apiHelpers';
import { emailConfigured, sendEmails, supportEmail } from '@/lib/email';
import { requireUser } from '@/lib/orgAccess';

/** GET reads and POST changes the email digest and the account deletion request. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;

  if (req.method === 'POST') {
    const { emailDigest, deletion, reason } = req.body || {};
    let error = null;
    if (typeof emailDigest === 'boolean') {
      ({ error } = await admin.from('notification_preferences')
        .upsert({ user_id: user.id, email_digest: emailDigest, ...(emailDigest ? { last_digest_at: new Date().toISOString() } : {}) }, { onConflict: 'user_id' }));
    } else if (deletion === 'request') {
      ({ error } = await admin.from('account_deletion_requests')
        .upsert({ user_id: user.id, reason: typeof reason === 'string' ? reason.trim().slice(0, 1000) || null : null }, { onConflict: 'user_id', ignoreDuplicates: true }));
      if (!error && supportEmail()) {
        await sendEmails([{ to: supportEmail(), subject: 'Account deletion request', text: `Member ${user.id} asked for their account to be deleted. Open Admin > Reports to handle it.` }]);
      }
    } else if (deletion === 'cancel') {
      ({ error } = await admin.from('account_deletion_requests').delete().eq('user_id', user.id));
    } else return res.status(400).json({ error: 'Nothing to change.' });
    if (isMissingSchema(error)) return res.status(503).json({ error: 'This is not available yet. Please use the contact page.' });
    if (error) {
      console.error('Preference change failed:', error.message);
      return res.status(500).json({ error: 'Your change could not be saved. Please try again.' });
    }
  }

  const [preferences, request] = await Promise.all([
    admin.from('notification_preferences').select('email_digest').eq('user_id', user.id).maybeSingle(),
    admin.from('account_deletion_requests').select('requested_at').eq('user_id', user.id).maybeSingle(),
  ]);
  const failed = [preferences.error, request.error].find((error) => error && !isMissingSchema(error));
  if (failed) {
    console.error('Preferences could not be read:', failed.message);
    return res.status(500).json({ error: 'Your settings could not be loaded. Please try again.' });
  }
  return res.status(200).json({
    emailDigest: preferences.data?.email_digest ?? false,
    emailAvailable: emailConfigured(),
    deletionRequestedAt: request.data?.requested_at ?? null,
  });
}
