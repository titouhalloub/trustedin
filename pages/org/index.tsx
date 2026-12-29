import { Badge } from '@/components/ui/badge';
import { PlatformPage, useT } from '@/components/platform/kit';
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
  const { t, label } = useT();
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
    if (!r.ok) return setMsg(t(j.error));
    setName('');
    setMsg('');
    load();
  };

  return (
    <PlatformPage title={t('Your organizations')} nav={<OrgNav />}>
      {orgs === null ? <p>{t('Loading…')}</p> : orgs.length === 0 ? (
        <div className="space-y-4">
          <p className="text-sm">{t('You are not part of an organization yet. Create one to manage a team and hiring workspace.')}</p>
          <input className="field me-2" placeholder={t('Organization name')} aria-label={t('Organization name')} value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm" onClick={create} disabled={name.trim().length < 2}>{t('Create organization')}</Button>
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
                    <p className="text-sm text-muted-foreground">{t('Your role: {role}', { role: label(`role_${org.role}`) })}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {org.customer_status === 'active' && <Badge variant="info">{t('Enterprise customer')}</Badge>}
                    {org.partner_status === 'approved' && <Badge variant="success">{t('Approved partner')}</Badge>}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {cards.map((card) => (
                    <Link key={card.href} href={card.href} className="rounded-md border p-4 hover:bg-accent">
                      <h3 className="mb-1 text-sm font-medium">{t(card.title)}</h3>
                      <p className="text-sm text-muted-foreground">{t(card.text)}</p>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PlatformPage>
  );
}
