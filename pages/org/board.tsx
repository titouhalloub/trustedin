import { PlatformPage, useT } from '@/components/platform/kit';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';

type Org = { id: number; name: string; role: string };
type Card = { id: string; stage: string; note: string | null; name: string; headline: string | null; kind: string; status: string | null; candidate_id?: string | null; job_id?: number | null; link?: string | null };
const STAGES = [['shortlist', 'Shortlist'], ['applied', 'Applied'], ['screening', 'Screening'], ['interview', 'Interview'], ['offer', 'Offer'], ['hired', 'Hired'], ['rejected', 'Rejected']] as const;

export default function OrgBoard() {
  const { t, label: word } = useT();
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
    call('/api/org/mine').then(({ j }) => { if (j[0]) { setOrg(j[0]); loadProjects(j[0]); call(`/api/org/import?org=${j[0].id}`).then((r) => r.ok && setImported(r.j.filter((c: any) => c.status !== 'declined'))); } else setMsg('You have no organization yet. Create one on the Overview tab first.'); });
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
  const editNote = (c: Card) => { const n = window.prompt(t('Note'), c.note || ''); if (n !== null) patch(c.id, { note: n }); };

  if (!org) return <PlatformPage title={t('Hiring board')} nav={<OrgNav />}><p className="text-sm">{t(msg || 'Loading…')}</p></PlatformPage>;
  return (
    <PlatformPage title={t('{name}: hiring board', { name: org.name })} description={t('Your role: {role}', { role: word(`role_${role}`) })} nav={<OrgNav />}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <select className="field" aria-label={t('Project')} value={project ?? ''} onChange={(e) => setProject(Number(e.target.value))}>
          {projects.length === 0 && <option value="">{t('No project yet')}</option>}
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {canEdit && <>
          <input className="field" placeholder={t('New project name')} aria-label={t('New project name')} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Button size="sm" variant="outline" onClick={createProject}>{t('Create project')}</Button>
        </>}
      </div>
      {canEdit && project && (
        <div className="mb-6 flex flex-wrap gap-2 text-sm">
          <select className="field" aria-label={t('Imported person')} value={importedId} onChange={(e) => setImportedId(e.target.value)}>
            <option value="">{t('Add an imported person…')}</option>
            {imported.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({word(`person_${c.status}`)})</option>)}
          </select>
          <Button size="sm" variant="outline" disabled={!importedId} onClick={() => add({ imported_id: importedId })}>{t('Add')}</Button>
          <input className="field w-72" placeholder={t('Profile link, @username or id')} aria-label={t('Profile link, username or id')} value={ref} onChange={(e) => setRef(e.target.value)} />
          <Button size="sm" variant="outline" disabled={!ref} onClick={() => add({ candidate_ref: ref })}>{t('Add member')}</Button>
        </div>
      )}
      {msg && <p className="text-sm text-destructive">{t(msg)}</p>}
      <div className="grid items-start gap-3 pb-2 md:auto-cols-[minmax(14rem,1fr)] md:grid-flow-col md:overflow-x-auto">
        {STAGES.map(([key, label]) => {
          const col = cards.filter((c) => c.stage === key);
          return (
            <section key={key} className="space-y-2 rounded-md bg-muted p-2">
              <h2 className="flex justify-between px-1 py-1 text-sm font-medium">{t(label)}<span className="tabular-nums text-muted-foreground">{col.length}</span></h2>
              {col.map((c) => (
                <article key={c.id} className="space-y-1.5 rounded-md bg-card p-3 text-sm shadow-card">
                  <div className="font-medium">{c.name}{c.kind === 'imported' && <span className="ms-1 text-xs text-muted-foreground">({word(`person_${c.status}`)})</span>}</div>
                  {c.headline && <div className="text-muted-foreground">{c.headline}</div>}
                  {c.kind === 'member' && <div className="text-xs text-muted-foreground">{t('Link: {state}', { state: word(`link_${c.link}`) })}{canEdit && c.link === 'none' && <Button size="sm" variant="outline" className="ms-2" onClick={() => requestLink(c)}>{t('Ask consent')}</Button>}</div>}
                  {c.note && <div className="text-xs text-foreground whitespace-pre-wrap">{c.note}</div>}
                  {canEdit && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <select className="field" aria-label={t('Stage of {name}', { name: c.name })} value={c.stage} onChange={(e) => patch(c.id, { stage: e.target.value })}>{STAGES.map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}</select>
                      {c.job_id && c.candidate_id && <Button asChild size="sm" variant="outline"><Link href={`/recruiter/jobs/${c.job_id}/evaluation?person=${c.candidate_id}`}>{t('Evaluate')}</Link></Button>}
                      <Button size="sm" variant="outline" onClick={() => editNote(c)}>{t('Note')}</Button>
                      <Button size="sm" variant="ghost" className="ms-auto text-destructive" onClick={() => remove(c.id)}>{t('Remove')}</Button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </PlatformPage>
  );
}
