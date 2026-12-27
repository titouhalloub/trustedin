import { PageHeader } from '@/components/PageHeader';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';

type Preferences = { emailDigest: boolean; emailAvailable: boolean; deletionRequestedAt: string | null };
type Person = { id: string; full_name: string | null };

export default function AccountSettings() {
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [blocked, setBlocked] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    Promise.all(['/api/account/preferences', '/api/safety/block'].map((url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); })))
      .then(([preferences, people]) => { setPrefs(preferences); setBlocked(people); })
      .catch(() => setFailed(true));
  }, []);

  const fail = (message?: string) => toast({ variant: 'destructive', title: 'That did not work', description: message || 'Please try again.' });

  const change = async (body: object, done: string) => {
    setBusy('preferences');
    const response = await fetch('/api/account/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const answer = await response?.json().catch(() => null);
    setBusy('');
    if (!response?.ok) return fail(answer?.error);
    setPrefs(answer);
    toast({ title: done });
  };

  const download = async () => {
    setBusy('export');
    const response = await fetch('/api/account/export').catch(() => null);
    setBusy('');
    if (!response?.ok) return fail((await response?.json().catch(() => null))?.error);
    const url = URL.createObjectURL(await response.blob());
    const link = Object.assign(document.createElement('a'), { href: url, download: 'trustedin-my-data.json' });
    link.click();
    URL.revokeObjectURL(url);
  };

  const unblock = async (person: Person) => {
    const response = await fetch('/api/safety/block', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: person.id }) }).catch(() => null);
    if (!response?.ok) return fail();
    setBlocked((list) => (list || []).filter((p) => p.id !== person.id));
  };

  const askDeletion = () => {
    if (window.confirm('Ask us to delete your account? Your profile, posts, messages and Trust Score will be removed. You can cancel until we do it.')) {
      change({ deletion: 'request' }, 'Deletion requested');
    }
  };

  return (
    <main className="page max-w-4xl">
      <PageHeader title="Account and data" back={{ href: '/settings', label: 'Settings' }} />
      {failed && <p role="alert" className="text-sm text-destructive">Your settings could not be loaded. Reload the page to try again.</p>}

      <Card>
        <CardHeader><CardTitle>Email summary</CardTitle><CardDescription>One email a day, only when you have unread notifications.</CardDescription></CardHeader>
        <CardContent>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={prefs?.emailDigest ?? false} disabled={!prefs || busy === 'preferences'}
              onChange={(e) => change({ emailDigest: e.target.checked }, e.target.checked ? 'Email summary turned on' : 'Email summary turned off')} />
            Send me a daily summary
          </label>
          {prefs && !prefs.emailAvailable && <p className="mt-2 text-sm text-muted-foreground">Emails are not switched on for this site yet, so nothing will be sent for now.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Blocked members</CardTitle><CardDescription>They cannot follow, connect with or message you.</CardDescription></CardHeader>
        <CardContent>
          {blocked?.length ? (
            <ul className="divide-y">{blocked.map((person) => (
              <li key={person.id} className="flex items-center justify-between py-2 text-sm">{person.full_name || 'Member'}<Button size="sm" variant="outline" onClick={() => unblock(person)}>Unblock</Button></li>
            ))}</ul>
          ) : <p className="text-sm text-muted-foreground">{blocked ? 'You have not blocked anyone.' : failed ? '' : 'Loading…'}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Download your data</CardTitle><CardDescription>Your profile, posts, messages you sent, applications, verifications and score history in one file.</CardDescription></CardHeader>
        <CardContent><Button variant="outline" onClick={download} disabled={busy === 'export'}>{busy === 'export' ? 'Preparing…' : 'Download'}</Button></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Delete your account</CardTitle><CardDescription>Our team deletes accounts by hand after a request.</CardDescription></CardHeader>
        <CardContent>
          {prefs?.deletionRequestedAt ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>Requested on {new Date(prefs.deletionRequestedAt).toLocaleDateString()}.</span>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => change({ deletion: 'cancel' }, 'Request cancelled')}>Cancel request</Button>
            </div>
          ) : <Button variant="destructive" disabled={!prefs || !!busy} onClick={askDeletion}>Request deletion</Button>}
        </CardContent>
      </Card>
    </main>
  );
}
