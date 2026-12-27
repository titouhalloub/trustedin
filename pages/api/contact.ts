import { createHash } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { sendEmails, supportEmail } from '@/lib/email';
import { enforceRateLimit } from '@/lib/rateLimit';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const TOPICS: Record<string, string> = { sales: 'Sales', support: 'Support', privacy: 'Privacy', abuse: 'Abuse report' };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const name = text(req.body?.name, 100), email = text(req.body?.email, 200), message = text(req.body?.message, 5000);
  const topic = TOPICS[req.body?.topic] || 'Support';
  // A field people cannot see: only automated senders fill it in.
  if (text(req.body?.company_site, 10)) return res.status(200).json({ ok: true });
  if (!name || !message || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter your name, a valid email address and a message.' });
  }

  // The visitor may not have an account, so the limit is per network address, stored only as a hash.
  const address = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const visitor = createHash('sha256').update(address).digest('hex').slice(0, 32);
  if (!(await enforceRateLimit(createSupabaseAdminClient(), res, { action: 'contact', userId: visitor, max: 5, windowSeconds: 3600 }))) return;

  const sent = supportEmail() && await sendEmails([{
    to: supportEmail(), replyTo: email, subject: `[${topic}] Message from ${name}`, text: `${message}\n\n${name}\n${email}`,
  }]);
  if (!sent) return res.status(503).json({ error: `Your message could not be sent from here. Please write to ${supportEmail()} instead.` });
  return res.status(200).json({ ok: true });
}
