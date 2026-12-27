import { EmptyState, PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type L = { organization_id: number; status: string; org_name: string; partner: boolean };

export default function OrgRequests() {
  const [rows, setRows] = useState<L[] | null>(null);
  const [msg, setMsg] = useState('');
  const load = async () => { const r = await fetch('/api/me/org-links'); setRows(r.ok ? await r.json() : []); };
  useEffect(() => { load(); }, []);
  const answer = async (organization_id: number, decision: string) => {
    const r = await fetch('/api/me/org-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id, decision }) });
    setMsg(r.ok ? 'Saved.' : (await r.json()).error); load();
  };
  return (
    <main className="page max-w-4xl">
      <PageHeader title="Organization requests" back={{ href: '/settings', label: 'Settings' }} />
      <p className="mb-4 text-sm text-muted-foreground">An organization that is considering you for a role can ask to link with your profile. If you accept, it may add “assessed by” credentials and confirm a placement on your profile. You can see these on your trust report. Declining tells them nothing else about you.</p>
      {msg && <p className="mb-2 text-sm" role="status">{msg}</p>}
      {rows === null ? <p role="status" className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <EmptyState title="No requests">Requests from organizations appear here.</EmptyState> : (
        <ul className="divide-y rounded-md bg-card shadow-card">
          {rows.map((r) => (
            <li key={r.organization_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><div className="font-medium">{r.org_name}</div><div className="text-sm text-muted-foreground">{r.partner ? 'Approved partner' : 'Organization'} · {r.status}</div></div>
              <div className="flex gap-2 text-sm">
                {r.status !== 'accepted' && <Button size="sm" onClick={() => answer(r.organization_id, 'accepted')}>Accept</Button>}
                {r.status !== 'declined' && <Button size="sm" variant="outline" onClick={() => answer(r.organization_id, 'declined')}>{r.status === 'accepted' ? 'Withdraw' : 'Decline'}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
