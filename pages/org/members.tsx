import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';

type Org = { id: number; name: string; role: string };
type Member = { user_id: string; role: string; status: string; name: string; username: string | null; headline: string | null; you: boolean };

const call = async (url: string, method = 'GET', body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, j: await r.json().catch(() => ({})) };
};

export default function OrgMembers() {
  const [org, setOrg] = useState<Org | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [ref, setRef] = useState('');
  const [role, setRole] = useState('recruiter');
  const [msg, setMsg] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = async (o: Org) => { const r = await call(`/api/org/members?org=${o.id}`); if (r.ok) setMembers(r.j); };
  useEffect(() => {
    call('/api/org/mine').then(({ j }) => { setLoaded(true); if (Array.isArray(j) && j[0]) { setOrg(j[0]); load(j[0]); } });
  }, []);

  const isOwner = org?.role === 'owner';
  const act = async (method: string, body: Record<string, unknown>, okMsg: string) => {
    if (!org) return;
    const r = await call('/api/org/members', method, { organization_id: org.id, ...body });
    setMsg(r.ok ? okMsg : r.j.error || 'Something went wrong.');
    if (r.ok) { if (method === 'POST') setRef(''); load(org); }
  };

  return (
    <main className="page">
      <PageHeader title={org ? `${org.name}: team` : 'Team'} />
      <OrgNav />
      {!loaded ? <p>Loading…</p> : !org ? <p>Create an organization first (Overview tab).</p> : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">Your role: {org.role}. Owners and recruiters can edit boards, import and issue credentials. Viewers can only look.</p>
          {isOwner && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <input className="field w-72" placeholder="Profile link, @username or id" aria-label="Profile link, username or id" value={ref} onChange={(e) => setRef(e.target.value)} />
              <select className="field" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
                <option value="recruiter">Recruiter (can edit)</option>
                <option value="viewer">Viewer (read-only)</option>
              </select>
              <Button size="sm" variant="outline" disabled={!ref.trim()} onClick={() => act('POST', { ref, role }, 'Teammate added.')}>Add teammate</Button>
            </div>
          )}
          {msg && <p className="mb-3 text-sm" role="status">{msg}</p>}
          <ul className="divide-y rounded-md bg-card shadow-card">
            {members.filter((m) => m.status === 'approved').map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-medium">{m.name}{m.you ? ' (you)' : ''}</div>
                  <div className="text-sm text-muted-foreground">{m.username ? `@${m.username}` : ''}{m.headline ? ` · ${m.headline}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {isOwner && m.role !== 'owner' ? (
                    <>
                      <select className="field" value={m.role} aria-label={`Role of ${m.name}`}
                        onChange={(e) => act('PATCH', { user_id: m.user_id, role: e.target.value }, 'Role updated.')}>
                        <option value="recruiter">Recruiter</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <Button size="sm" variant="outline" onClick={() => { if (confirm(`Remove ${m.name} from ${org.name}?`)) act('DELETE', { user_id: m.user_id }, 'Teammate removed.'); }}>Remove</Button>
                    </>
                  ) : <span className="capitalize text-muted-foreground">{m.role}</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
