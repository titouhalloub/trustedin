import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { rich, useVisitorT } from '@/components/platform/visitor';

export default function ClaimProfile() {
  const { t, lang, dir } = useVisitorT();
  const { query } = useRouter();
  const token = typeof query.token === 'string' ? query.token : '';
  const [info, setInfo] = useState<{ organization: string; full_name: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'done' | 'error'>('loading');

  useEffect(() => {
    if (!token) return;
    fetch(`/api/org/claim?token=${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json();
      if (r.ok) { setInfo(j); setState('ready'); } else { setMsg(t(j.error)); setState('error'); }
    });
  }, [token]);

  const act = async (action: 'accept' | 'decline') => {
    const r = await fetch('/api/org/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, action }) });
    const j = await r.json();
    setMsg(r.ok ? (action === 'accept' ? t('Done. Your profile is linked.') : t('Your details were deleted.')) : t(j.error));
    setState(r.ok ? 'done' : 'ready');
  };

  return (
    <main lang={lang} dir={dir} className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-12">
      <Logo />
      <h1 className="page-title mb-4 mt-8">{t('Claim your Trustedin profile')}</h1>
      {state === 'loading' && <p>{t('Loading…')}</p>}
      {state === 'error' && <p className="text-destructive">{t(msg)}</p>}
      {state === 'ready' && info && (
        <div className="space-y-4">
          <p>{rich(t('{organization} added {name} to their talent list. Nobody else can see it unless you accept.'), { organization: <strong>{info.organization}</strong>, name: <strong>{info.full_name}</strong> })}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline"><Link href={`/auth?redirect=${encodeURIComponent(`/claim-profile?token=${token}`)}`}>{t('Sign in or create an account')}</Link></Button>
            <Button onClick={() => act('accept')}>{t('Accept')}</Button>
            <Button variant="outline" onClick={() => act('decline')}>{t('Decline and delete my data')}</Button>
          </div>
          {msg && <p className="text-destructive">{t(msg)}</p>}
        </div>
      )}
      {state === 'done' && <p>{t(msg)}</p>}
    </main>
  );
}
