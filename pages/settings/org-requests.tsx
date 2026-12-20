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
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/settings" className="text-sm text-blue-600">← Settings</Link>
      <h1 className="my-3 text-2xl font-semibold">Organization requests</h1>
      <p className="mb-4 text-sm text-gray-600">An organization that is considering you for a role can ask to link with your profile. If you accept, it may add “assessed by” credentials and confirm a placement on your profile. You can see these on your trust report. Declining tells them nothing else about you.</p>
      {msg && <p className="mb-2 text-sm" role="status">{msg}</p>}
      {rows === null ? <p>Loading…</p> : rows.length === 0 ? <p>No requests.</p> : (
        <ul className="divide-y rounded border bg-white">
          {rows.map((r) => (
            <li key={r.organization_id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div><div className="font-medium">{r.org_name}</div><div className="text-sm text-gray-600">{r.partner ? 'Approved partner' : 'Organization'} · {r.status}</div></div>
              <div className="flex gap-2 text-sm">
                {r.status !== 'accepted' && <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={() => answer(r.organization_id, 'accepted')}>Accept</button>}
                {r.status !== 'declined' && <button className="rounded border px-3 py-1" onClick={() => answer(r.organization_id, 'declined')}>{r.status === 'accepted' ? 'Withdraw' : 'Decline'}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
