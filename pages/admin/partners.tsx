import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';

export default function AdminPartners() {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const load = async () => {
    const r = await fetch('/api/admin/partners');
    const j = await r.json();
    if (r.ok) setRows(j); else setMsg(j.error);
  };
  useEffect(() => { load(); }, []);
  const decide = async (organization_id: number, decision: 'approved' | 'rejected') => {
    const r = await fetch('/api/admin/partners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id, decision }) });
    if (r.ok) load(); else setMsg((await r.json()).error);
  };
  return (
    <main className="page">
      <PageHeader title="Partner approvals" back={{ href: '/admin', label: 'Admin' }} />
      {msg && <p className="text-destructive">{msg}</p>}
      <div className="overflow-x-auto rounded-md bg-card shadow-card"><table className="w-full text-sm [&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-start [&_th]:font-medium [&_th]:text-muted-foreground">
        <thead><tr className="text-start"><th>Organization</th><th>Status</th><th /></tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-t"><td>{o.name}</td><td>{o.partner_status}</td>
            <td className="space-x-2">
              {o.partner_status !== 'approved' && <Button size="sm" variant="outline" onClick={() => decide(o.id, 'approved')}>Approve</Button>}
              {o.partner_status !== 'rejected' && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => decide(o.id, 'rejected')}>Reject</Button>}
            </td></tr>
        ))}</tbody>
      </table></div>
    </main>
  );
}
