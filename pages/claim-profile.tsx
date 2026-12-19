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
    <main className="mx-auto max-w-lg p-6">
      <h1 className="text-2xl font-semibold mb-4">Claim your TrustedIn profile</h1>
      {state === 'loading' && <p>Loading…</p>}
      {state === 'error' && <p className="text-red-600">{msg}</p>}
      {state === 'ready' && info && (
        <div className="space-y-4">
          <p><strong>{info.organization}</strong> added <strong>{info.full_name}</strong> to their talent list. Nobody else can see it unless you accept.</p>
          <div className="flex gap-3">
            <Link href={`/auth?redirect=${encodeURIComponent(`/claim-profile?token=${token}`)}`} className="px-4 py-2 rounded border">Sign in / create account</Link>
            <button onClick={() => act('accept')} className="px-4 py-2 rounded bg-blue-600 text-white">Accept</button>
            <button onClick={() => act('decline')} className="px-4 py-2 rounded border">Decline and delete my data</button>
          </div>
          {msg && <p className="text-red-600">{msg}</p>}
        </div>
      )}
      {state === 'done' && <p>{msg}</p>}
    </main>
  );
}
