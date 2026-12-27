import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function ShareSettings() {
  const [data, setData] = useState<{ shares: any[]; orgs: { id: number; name: string }[] } | null>(null);
  const [orgId, setOrgId] = useState('');
  const [lang, setLang] = useState('en');
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => { const r = await fetch('/api/share/manage'); if (r.ok) setData(await r.json()); else setMsg('Sign in to manage your links.'); };
  useEffect(() => { load(); }, []);
  const create = async () => {
    const r = await fetch('/api/share/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: orgId || null, lang }) });
    const j = await r.json();
    if (r.ok) { setLink(window.location.origin + j.path); setMsg(''); load(); } else setMsg(j.error);
  };
  const revoke = async (id: string) => { await fetch(`/api/share/manage?id=${id}`, { method: 'DELETE' }); load(); };

  if (!data) return <main className="page max-w-4xl">{msg || 'Loading…'}</main>;
  return (
    <main className="mx-auto max-w-2xl p-6 space-y-4">
      <PageHeader title="Share your verified profile" back={{ href: '/settings', label: 'Settings' }} />
      <p className="text-sm text-muted-foreground">Anyone with the link sees your name, headline, verifications, experience, education and skills. Never your email. Revoke it any time; links expire after 90 days.</p>
      <div className="my-4 flex flex-wrap gap-2">
        <select className="field" aria-label="Organization shown on the link" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
          <option value="">No organization branding</option>
          {data.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select className="field" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
        <Button size="sm" onClick={create}>Create link</Button>
      </div>
      {link && <p className="text-sm break-all">New link (shown once): <a className="underline" href={link}>{link}</a></p>}
      {msg && <p className="text-destructive text-sm">{msg}</p>}
      <ul className="mt-6 divide-y rounded-md bg-card px-4 text-sm shadow-card empty:hidden">{data.shares.filter((s) => !s.revoked_at).map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 py-3"><span>{s.lang.toUpperCase()} · {s.views} views · expires {new Date(s.expires_at).toLocaleDateString()}</span>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => revoke(s.id)}>Revoke</Button></li>
      ))}</ul>
    </main>
  );
}
