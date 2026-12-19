import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';
import Papa from 'papaparse';

type Org = { id: number; name: string; role: string };
type Row = Record<string, string>;

export default function OrgImport() {
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [name, setName] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [list, setList] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const loadOrgs = async () => {
    const r = await fetch('/api/org/mine');
    if (!r.ok) return setOrgs([]);
    const j: Org[] = await r.json();
    setOrgs(j); if (j[0]) setOrg((o) => o || j[0]);
  };
  const loadList = async (id: number) => {
    const r = await fetch(`/api/org/import?org=${id}`);
    if (r.ok) setList(await r.json());
  };
  useEffect(() => { loadOrgs(); }, []);
  useEffect(() => { if (org) loadList(org.id); }, [org]);

  const post = async (url: string, body: any) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: r.ok, j: await r.json() };
  };
  const create = async () => {
    const { ok, j } = await post('/api/org/create', { name });
    if (!ok) return setMsg(j.error);
    setName(''); await loadOrgs();
  };
  const onFile = (f: File) => Papa.parse<Row>(f, {
    header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '_'),
    complete: (r) => setRows(r.data.slice(0, 500)),
  });
  const doImport = async () => {
    if (!org) return;
    const { ok, j } = await post('/api/org/import', { organization_id: org.id, rows });
    setMsg(ok ? `Imported ${j.imported}. Skipped ${j.skipped?.length || 0}.` : j.error);
    if (ok) { setRows([]); loadList(org.id); }
  };
  const invite = async () => {
    if (!org) return;
    const { ok, j } = await post('/api/org/invite', { organization_id: org.id });
    setMsg(ok ? `Invitations sent: ${j.sent}, failed: ${j.failed}.` : j.error);
    loadList(org.id);
  };

  if (orgs === null) return <main className="p-6">Loading…</main>;
  return (
    <main className="mx-auto max-w-4xl p-6 space-y-6">
      <OrgNav />
      <h1 className="text-2xl font-semibold">Import candidates</h1>
      {orgs.length === 0 ? (
        <div className="space-y-2">
          <p>Create your organization first.</p>
          <input className="border rounded px-2 py-1 mr-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="Organization name" />
          <button className="px-3 py-1 rounded bg-blue-600 text-white" onClick={create}>Create</button>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-600">
            Organization: <strong>{org?.name}</strong>. Imported people stay private to your team until they accept an email invitation.
            CSV columns: email, full_name, headline, location, skills, languages, years_experience (skills and languages separated by ; or ,).
          </p>
          <input type="file" accept=".csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          {rows.length > 0 && (
            <div className="space-y-2">
              <p>{rows.length} rows ready.</p>
              <button className="px-3 py-1 rounded bg-blue-600 text-white" onClick={doImport}>Import</button>
            </div>
          )}
          <div>
            <button className="px-3 py-1 rounded border" onClick={invite}>Send invitations to pending people</button>
          </div>
          {msg && <p className="text-sm">{msg}</p>}
          <table className="w-full text-sm">
            <thead><tr className="text-left"><th>Name</th><th>Email</th><th>Location</th><th>Status</th></tr></thead>
            <tbody>{list.map((c) => <tr key={c.id} className="border-t"><td>{c.full_name}</td><td>{c.email}</td><td>{c.location}</td><td>{c.status}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </main>
  );
}
