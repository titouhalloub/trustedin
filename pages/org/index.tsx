import { useEffect, useState } from 'react';
import Link from 'next/link';
import OrgNav from '@/components/org/OrgNav';

type Org = { id: number; name: string; role: string };

const CARDS = [
  { href: '/org/members', title: 'Team', text: 'Add colleagues by @username and choose recruiter (can edit) or viewer (read-only).' },
  { href: '/org/import', title: 'Import candidates', text: 'Upload a CSV. Each person gets an invitation and stays private to your team until they accept.' },
  { href: '/org/board', title: 'Hiring board', text: 'Shortlist, interview and placed columns for each project, with notes.' },
  { href: '/org/credentials', title: 'Partner credentials', text: 'Request partner approval, then issue assessed-by credentials and confirm placements.' },
];

export default function OrgHome() {
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [name, setName] = useState('TalentBridge');
  const [msg, setMsg] = useState('');

  const load = async () => { const r = await fetch('/api/org/mine'); setOrgs(r.ok ? await r.json() : []); };
  useEffect(() => { load(); }, []);
  const create = async () => {
    const r = await fetch('/api/org/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setName(''); setMsg(''); load();
  };

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl font-semibold">Your organization</h1>
      <OrgNav />
      {orgs === null ? <p>Loading…</p> : orgs.length === 0 ? (
        <div className="space-y-2">
          <p>You are not part of an organization yet. Create one to import candidates and run hiring boards (sign in first if this fails).</p>
          <input className="mr-2 rounded border px-2 py-1" placeholder="Organization name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={create}>Create organization</button>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-gray-600">{orgs.map((o) => `${o.name} (${o.role})`).join(', ')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {CARDS.map((c) => (
              <Link key={c.href} href={c.href} className="rounded-lg border bg-white p-4 hover:border-blue-400">
                <h2 className="mb-1 font-semibold">{c.title}</h2>
                <p className="text-sm text-gray-600">{c.text}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
