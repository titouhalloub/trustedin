import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';

type Org = { id: number; name: string; role: string };
type Card = { id: string; stage: string; note: string | null; name: string; headline: string | null; kind: string; status: string | null; candidate_id?: string | null; link?: string | null };
const STAGES = [['shortlist', 'Shortlist'], ['interview', 'Interview'], ['placed', 'Placed']] as const;

export default function OrgBoard() {
  const [org, setOrg] = useState<Org | null>(null);
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [role, setRole] = useState('viewer');
  const [project, setProject] = useState<number | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [imported, setImported] = useState<any[]>([]);
  const [newName, setNewName] = useState('');
  const [ref, setRef] = useState('');
  const [importedId, setImportedId] = useState('');
  const [msg, setMsg] = useState('');
  const canEdit = role === 'owner' || role === 'recruiter';

  const call = async (url: string, method = 'GET', body?: any) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { ok: r.ok, j: await r.json() };
  };
  const loadProjects = async (o: Org) => {
    const { ok, j } = await call(`/api/org/projects?org=${o.id}`);
    if (!ok) return setMsg(j.error);
    setProjects(j.projects); setRole(j.role);
    if (j.projects[0]) setProject((p) => p ?? j.projects[0].id);
  };
  const loadCards = async (o: Org, p: number) => {
    const { ok, j } = await call(`/api/org/pipeline?org=${o.id}&project=${p}`);
    if (ok) setCards(j.cards); else setMsg(j.error);
  };
  useEffect(() => {
    call('/api/org/mine').then(({ j }) => { if (j[0]) { setOrg(j[0]); loadProjects(j[0]); call(`/api/org/import?org=${j[0].id}`).then((r) => r.ok && setImported(r.j.filter((c: any) => c.status !== 'declined'))); } else setMsg('Create an organization first (Import candidates page).'); });
  }, []);
  useEffect(() => { if (org && project) loadCards(org, project); }, [org, project]);

  const refresh = () => org && project && loadCards(org, project);
  const createProject = async () => {
    const { ok, j } = await call('/api/org/projects', 'POST', { organization_id: org!.id, name: newName });
    if (!ok) return setMsg(j.error);
    setNewName(''); setProject(j.id); loadProjects(org!);
  };
  const add = async (body: any) => {
    const { ok, j } = await call('/api/org/pipeline', 'POST', { organization_id: org!.id, project_id: project, ...body });
    setMsg(ok ? '' : j.error); if (ok) { setRef(''); setImportedId(''); refresh(); }
  };
  const patch = async (id: string, body: any) => { const { ok, j } = await call('/api/org/pipeline', 'PATCH', { organization_id: org!.id, id, ...body }); if (!ok) setMsg(j.error); refresh(); };
  const remove = async (id: string) => { await call(`/api/org/pipeline?org=${org!.id}&id=${id}`, 'DELETE'); refresh(); };
  const requestLink = async (c: Card) => { const { ok, j } = await call('/api/org/links', 'POST', { organization_id: org!.id, candidate_id: c.candidate_id }); setMsg(ok ? 'Request sent. They accept under Settings → Organization requests.' : j.error); refresh(); };
  const editNote = (c: Card) => { const n = window.prompt('Note', c.note || ''); if (n !== null) patch(c.id, { note: n }); };

  if (!org) return <main className="p-6">{msg || 'Loading…'}</main>;
  return (
    <main className="mx-auto max-w-5xl p-4 space-y-4">
      <OrgNav />
      <h1 className="text-2xl font-semibold">{org.name}: hiring board</h1>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="border rounded px-2 py-1" value={project ?? ''} onChange={(e) => setProject(Number(e.target.value))}>
          {projects.length === 0 && <option value="">No project yet</option>}
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {canEdit && <>
          <input className="border rounded px-2 py-1" placeholder="New project name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="px-3 py-1 rounded border" onClick={createProject}>Create project</button>
        </>}
        <span className="text-gray-500 ml-auto">Your role: {role}</span>
      </div>
      {canEdit && project && (
        <div className="flex flex-wrap gap-2 text-sm">
          <select className="border rounded px-2 py-1" value={importedId} onChange={(e) => setImportedId(e.target.value)}>
            <option value="">Add an imported person…</option>
            {imported.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.status})</option>)}
          </select>
          <button className="px-3 py-1 rounded border" disabled={!importedId} onClick={() => add({ imported_id: importedId })}>Add</button>
          <input className="border rounded px-2 py-1 w-72" placeholder="Profile link, @username or id" value={ref} onChange={(e) => setRef(e.target.value)} />
          <button className="px-3 py-1 rounded border" disabled={!ref} onClick={() => add({ candidate_ref: ref })}>Add member</button>
        </div>
      )}
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        {STAGES.map(([key, label], si) => {
          const col = cards.filter((c) => c.stage === key);
          return (
            <section key={key} className="rounded-lg border bg-gray-50 p-2 space-y-2">
              <h2 className="font-semibold px-1">{label} ({col.length})</h2>
              {col.map((c) => (
                <article key={c.id} className="rounded border bg-white p-2 text-sm space-y-1">
                  <div className="font-medium">{c.name}{c.kind === 'imported' && <span className="ml-1 text-xs text-gray-500">({c.status})</span>}</div>
                  {c.headline && <div className="text-gray-600">{c.headline}</div>}
                  {c.kind === 'member' && <div className="text-xs text-gray-500">Link: {c.link === 'none' ? 'not requested' : c.link}{canEdit && c.link === 'none' && <button className="ml-2 text-blue-600" onClick={() => requestLink(c)}>Ask consent</button>}</div>}
                  {c.note && <div className="text-xs text-gray-700 whitespace-pre-wrap">{c.note}</div>}
                  {canEdit && (
                    <div className="flex gap-2 text-xs pt-1">
                      {si > 0 && <button onClick={() => patch(c.id, { stage: STAGES[si - 1][0] })}>← {STAGES[si - 1][1]}</button>}
                      {si < 2 && <button onClick={() => patch(c.id, { stage: STAGES[si + 1][0] })}>{STAGES[si + 1][1]} →</button>}
                      <button onClick={() => editNote(c)}>Note</button>
                      <button className="text-red-600 ml-auto" onClick={() => remove(c.id)}>Remove</button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}
