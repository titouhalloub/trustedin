import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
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
  const [name, setName] = useState('');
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
    <main className="page">
      <PageHeader title={'Your organizations'} />
      <OrgNav />
      {orgs === null ? <p>Loading…</p> : orgs.length === 0 ? (
        <div className="space-y-4">
          <p className="text-sm">You are not part of an organization yet. Create one to manage a team and hiring workspace.</p>
          <input className="field me-2" placeholder="Organization name" aria-label="Organization name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm" onClick={create} disabled={name.trim().length < 2}>Create organization</Button>
          {msg && <p className="text-sm text-destructive">{msg}</p>}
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
              <section key={org.id} className="rounded-md bg-card p-5 shadow-card">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{org.name}</h2>
                    <p className="text-sm text-muted-foreground">Your role: {org.role}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {org.customer_status === 'active' && <Badge variant="info">Enterprise customer</Badge>}
                    {org.partner_status === 'approved' && <Badge variant="success">Approved partner</Badge>}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {cards.map((card) => (
                    <Link key={card.href} href={card.href} className="rounded-md border p-4 hover:bg-accent">
                      <h3 className="mb-1 text-sm font-medium">{card.title}</h3>
                      <p className="text-sm text-muted-foreground">{card.text}</p>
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
