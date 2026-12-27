import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';

export default function ClaimProfile() {
  const { query } = useRouter();
  const token = typeof query.token === 'string' ? query.token : '';
  const [info, setInfo] = useState<{ organization: string; full_name: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'done' | 'error'>('loading');

  useEffect(() => {
    if (!token) return;
    fetch(`/api/org/claim?token=${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json();
      if (r.ok) { setInfo(j); setState('ready'); } else { setMsg(j.error); setState('error'); }
    });
  }, [token]);

  const act = async (action: 'accept' | 'decline') => {
    const r = await fetch('/api/org/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, action }) });
    const j = await r.json();
    setMsg(r.ok ? (action === 'accept' ? 'Done. Your profile is linked.' : 'Your details were deleted.') : j.error);
    setState(r.ok ? 'done' : 'ready');
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-12">
      <Logo />
      <h1 className="page-title mb-4 mt-8">Claim your Trustedin profile</h1>
      {state === 'loading' && <p>Loading…</p>}
      {state === 'error' && <p className="text-destructive">{msg}</p>}
      {state === 'ready' && info && (
        <div className="space-y-4">
          <p><strong>{info.organization}</strong> added <strong>{info.full_name}</strong> to their talent list. Nobody else can see it unless you accept.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline"><Link href={`/auth?redirect=${encodeURIComponent(`/claim-profile?token=${token}`)}`}>Sign in or create an account</Link></Button>
            <Button onClick={() => act('accept')}>Accept</Button>
            <Button variant="outline" onClick={() => act('decline')}>Decline and delete my data</Button>
          </div>
          {msg && <p className="text-destructive">{msg}</p>}
        </div>
      )}
      {state === 'done' && <p>{msg}</p>}
    </main>
  );
}
