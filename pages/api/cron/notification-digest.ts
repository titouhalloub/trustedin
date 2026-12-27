import type { NextApiRequest, NextApiResponse } from 'next';
import { getBaseUrl } from '@/lib/baseUrl';
import { emailConfigured, sendEmails, type Email } from '@/lib/email';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

export const config = { maxDuration: 60 };

const LINES: Record<string, (name: string) => string> = {
  new_follower: (name) => `${name} started following you.`,
  connection_accepted: (name) => `${name} accepted your connection request.`,
  connection_request: (name) => `${name} sent you a connection request.`,
};

/** Once a day: one email with the unread notifications of each member who turned the digest on. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  if (!emailConfigured()) return res.status(200).json({ sent: 0, skipped: 'Email is not configured.' });

  const admin = createSupabaseAdminClient();
  const base = getBaseUrl();
  const startedAt = Date.now();
  let sent = 0, failed = 0;

  while (Date.now() - startedAt < 40_000) {
    const { data: members, error } = await admin.from('notification_preferences').select('user_id, last_digest_at')
      .eq('email_digest', true).or(`last_digest_at.is.null,last_digest_at.lt.${new Date(Date.now() - 20 * 3600_000).toISOString()}`)
      .order('last_digest_at', { ascending: true, nullsFirst: true }).limit(50);
    if (error) {
      console.error('Digest members could not be read:', error.message);
      return res.status(500).json({ error: 'The digest could not be prepared.', sent });
    }
    if (!members.length) break;

    const now = new Date().toISOString();
    const emails = (await Promise.all(members.map(async (member): Promise<Email | null> => {
      const since = member.last_digest_at || new Date(Date.now() - 86400_000).toISOString();
      const { data: rows } = await admin.from('notifications').select('type, actor_id').eq('user_id', member.user_id).eq('read', false)
        .gt('created_at', since).order('created_at', { ascending: false }).limit(20);
      if (!rows?.length) return null;
      const [{ data: account }, { data: actors }] = await Promise.all([
        admin.auth.admin.getUserById(member.user_id),
        admin.from('profiles').select('id, full_name').in('id', [...new Set(rows.map((row) => row.actor_id).filter(Boolean))]),
      ]);
      if (!account?.user?.email) return null;
      const names = new Map((actors || []).map((actor) => [actor.id, actor.full_name]));
      const lines = rows.map((row) => (LINES[row.type] || (() => 'You have a new notification.'))(names.get(row.actor_id) || 'Someone'));
      return {
        to: account.user.email,
        subject: rows.length === 1 ? 'You have a new notification on TrustedIn' : `You have ${rows.length} new notifications on TrustedIn`,
        text: `${lines.map((line) => `- ${line}`).join('\n')}\n\nOpen TrustedIn: ${base}/feed\n\nTo stop these emails, turn them off here: ${base}/settings/account`,
      };
    }))).filter((email): email is Email => !!email);

    // Marked as done before sending: if something fails, one digest is lost instead of being sent again and again.
    const { error: markError } = await admin.from('notification_preferences').update({ last_digest_at: now }).in('user_id', members.map((m) => m.user_id));
    if (markError) return res.status(500).json({ error: 'The digest could not be recorded, so nothing more was sent.', sent });
    if (emails.length) {
      if (await sendEmails(emails)) sent += emails.length; else failed += emails.length;
    }
  }
  return res.status(200).json({ sent, failed });
}
