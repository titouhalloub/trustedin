import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { PublicPage } from '@/components/PublicPage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const TOPICS = [['sales', 'Plans and sales'], ['support', 'Help with my account'], ['privacy', 'Privacy'], ['abuse', 'Report a problem with a member']];

export default function ContactPage() {
  const router = useRouter();
  const [topic, setTopic] = useState('support');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (TOPICS.some(([value]) => value === router.query.topic)) setTopic(String(router.query.topic));
  }, [router.query.topic]);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setState('sending');
    setError('');
    const response = await fetch('/api/contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, topic }),
    }).catch(() => null);
    if (response?.ok) return setState('sent');
    const answer = await response?.json().catch(() => null);
    setError(answer?.error || 'Your message could not be sent. Please try again.');
    setState('idle');
  };

  return (
    <PublicPage title="Contact" description="Tell us what you need and we will answer by email.">
      {state === 'sent' ? (
        <p role="status" className="rounded-md border p-4">Your message was sent. We will answer at the email address you gave.</p>
      ) : (
        <form onSubmit={send} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="topic">Subject</Label>
            <select id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              {TOPICS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="name">Your name</Label><Input id="name" name="name" required maxLength={100} autoComplete="name" /></div>
            <div className="space-y-2"><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" required maxLength={200} autoComplete="email" /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="message">Message</Label><Textarea id="message" name="message" required rows={6} maxLength={5000} /></div>
          <div className="hidden" aria-hidden="true"><input name="company_site" tabIndex={-1} autoComplete="off" /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</Button>
        </form>
      )}
    </PublicPage>
  );
}
