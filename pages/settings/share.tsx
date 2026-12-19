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

  if (!data) return <main className="p-6">{msg || 'Loading…'}</main>;
  return (
    <main className="mx-auto max-w-2xl p-6 space-y-4">
      <Link href="/settings" className="text-sm text-blue-600 hover:underline">← Settings</Link>
      <h1 className="text-2xl font-semibold">Share your verified profile</h1>
      <p className="text-sm text-gray-600">Anyone with the link sees your name, headline, verifications, experience, education and skills. Never your email. Revoke it any time; links expire after 90 days.</p>
      <div className="flex flex-wrap gap-2">
        <select className="border rounded px-2 py-1" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
          <option value="">No organization branding</option>
          {data.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select className="border rounded px-2 py-1" value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
        <button className="px-3 py-1 rounded bg-blue-600 text-white" onClick={create}>Create link</button>
      </div>
      {link && <p className="text-sm break-all">New link (shown once): <a className="underline" href={link}>{link}</a></p>}
      {msg && <p className="text-red-600 text-sm">{msg}</p>}
      <ul className="text-sm divide-y">{data.shares.filter((s) => !s.revoked_at).map((s) => (
        <li key={s.id} className="flex justify-between py-2"><span>{s.lang.toUpperCase()} · {s.views} views · expires {new Date(s.expires_at).toLocaleDateString()}</span>
          <button className="text-red-600" onClick={() => revoke(s.id)}>Revoke</button></li>
      ))}</ul>
    </main>
  );
}
