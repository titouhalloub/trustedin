import { useEffect, useState } from 'react';
import Link from 'next/link';
import OrgNav from '@/components/org/OrgNav';

type Org = {
  id: number;
  name: string;
  role: string;
  partner_status: 'none' | 'requested' | 'approved' | 'rejected';
  customer_status: 'none' | 'active' | 'suspended';
};

const BASE_CARDS = [
  { href: '/org/members', title: 'Team', text: 'Add colleagues and assign recruiter or viewer access.' },
  { href: '/org/import', title: 'Import candidates', text: 'Invite candidates into your private organization workspace.' },
  { href: '/org/board', title: 'Hiring board', text: 'Manage shortlists, interviews and placements.' },
];

export default function OrgHome() {
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [name, setName] = useState('TalentBridge');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const r = await fetch('/api/org/mine');
    setOrgs(r.ok ? await r.json() : []);
  };

  useEffect(() => { load(); }, []);

  const create = async () => {
    const r = await fetch('/api/org/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setName('');
    setMsg('');
    load();
  };

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl font-semibold">Your organizations</h1>
      <OrgNav />
      {orgs === null ? <p>Loading…</p> : orgs.length === 0 ? (
        <div className="space-y-2">
          <p>You are not part of an organization yet. Create one to manage a team and hiring workspace (sign in first if this fails).</p>
          <input className="mr-2 rounded border px-2 py-1" placeholder="Organization name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={create}>Create organization</button>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
        </div>
      ) : (
        <div className="space-y-6">
          {orgs.map((org) => {
            const cards = [
              ...BASE_CARDS,
              ...(org.customer_status === 'active'
                ? [{ href: '/recruiter/jobs', title: 'Job postings', text: 'Publish and manage jobs under your enterprise name.' }]
                : []),
              ...(org.partner_status === 'approved'
                ? [{ href: '/org/credentials', title: 'Partner credentials', text: 'Issue assessed-by credentials and confirm placements.' }]
                : []),
            ];
            return (
              <section key={org.id} className="rounded-xl border p-4">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{org.name}</h2>
                    <p className="text-sm text-gray-600">Your role: {org.role}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {org.customer_status === 'active' && <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-800">Enterprise customer</span>}
                    {org.partner_status === 'approved' && <span className="rounded-full bg-green-100 px-3 py-1 text-green-800">Approved partner</span>}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {cards.map((card) => (
                    <Link key={card.href} href={card.href} className="rounded-lg border bg-white p-4 hover:border-blue-400">
                      <h3 className="mb-1 font-semibold">{card.title}</h3>
                      <p className="text-sm text-gray-600">{card.text}</p>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
