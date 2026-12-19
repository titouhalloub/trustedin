import { useEffect, useState } from 'react';
import Link from 'next/link';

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
    <main className="mx-auto max-w-3xl p-6 space-y-4">
      <Link href="/admin" className="text-sm text-blue-600 hover:underline">← Admin</Link>
      <h1 className="text-2xl font-semibold">Partner approvals</h1>
      {msg && <p className="text-red-600">{msg}</p>}
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th>Organization</th><th>Status</th><th /></tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-t"><td>{o.name}</td><td>{o.partner_status}</td>
            <td className="space-x-2">
              {o.partner_status !== 'approved' && <button className="text-green-700" onClick={() => decide(o.id, 'approved')}>Approve</button>}
              {o.partner_status !== 'rejected' && <button className="text-red-600" onClick={() => decide(o.id, 'rejected')}>Reject</button>}
            </td></tr>
        ))}</tbody>
      </table>
    </main>
  );
}
