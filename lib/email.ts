import { BRAND } from '@/lib/brand';

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export const supportEmail = () => process.env.CONTACT_EMAIL || BRAND.parent?.contactEmail || '';

export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.TRUSTEDIN_FROM_EMAIL;

export interface Email { to: string; subject: string; text: string; html?: string; replyTo?: string }

/** Sends up to 100 emails in one request. Returns false when email is not set up or the provider refuses. */
export async function sendEmails(emails: Email[]): Promise<boolean> {
  if (!emailConfigured() || emails.length === 0 || emails.length > 100) return false;
  try {
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(emails.map(({ to, subject, text, html, replyTo }) => ({
        from: process.env.TRUSTEDIN_FROM_EMAIL, to: [to], subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 200), text,
        ...(html ? { html } : {}), ...(replyTo ? { reply_to: replyTo } : {}),
      }))),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) console.error('Email provider refused the request:', response.status);
    return response.ok;
  } catch (error: any) {
    console.error('Email could not be sent:', error?.message);
    return false;
  }
}
