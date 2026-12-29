import { PlatformPage, useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';
import Papa from 'papaparse';

type Org = { id: number; name: string; role: string };
type Row = Record<string, string>;

export default function OrgImport() {
  const { t, label } = useT();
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
    if (!ok) return setMsg(t(j.error));
    setName(''); await loadOrgs();
  };
  const onFile = (f: File) => Papa.parse<Row>(f, {
    header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '_'),
    complete: (r) => setRows(r.data.slice(0, 500)),
  });
  const doImport = async () => {
    if (!org) return;
    const { ok, j } = await post('/api/org/import', { organization_id: org.id, rows });
    setMsg(ok ? t('Imported: {done}. Skipped: {skipped}.', { done: j.imported, skipped: j.skipped?.length || 0 }) : t(j.error));
    if (ok) { setRows([]); loadList(org.id); }
  };
  const invite = async () => {
    if (!org) return;
    const { ok, j } = await post('/api/org/invite', { organization_id: org.id });
    setMsg(ok ? t('Invitations sent: {sent}. Failed: {failed}.', { sent: j.sent, failed: j.failed }) : t(j.error));
    loadList(org.id);
  };

  if (orgs === null) return <PlatformPage title={t('Import candidates')} nav={<OrgNav />}><p>{t('Loading…')}</p></PlatformPage>;
  return (
    <PlatformPage title={t('Import candidates')} nav={<OrgNav />}>
      {orgs.length === 0 ? (
        <div className="space-y-2">
          <p>{t('Create your organization first.')}</p>
          <input className="field me-2" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Organization name')} aria-label={t('Organization name')} />
          <Button size="sm" onClick={create}>{t('Create')}</Button>
        </div>
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            <strong className="block text-foreground">{org?.name}</strong>
            {t('Imported people stay private to your team until they accept an email invitation.')}{' '}
            {t('The file is a CSV with these column names. Separate skills and languages with ; or ,')}
            <code className="mt-1 block break-words text-xs" dir="ltr">email, full_name, headline, location, skills, languages, years_experience</code>
          </p>
          <input type="file" accept=".csv" aria-label={t('CSV file')} className="block text-sm" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          {rows.length > 0 && (
            <div className="space-y-2">
              <p>{t('Rows ready: {n}', { n: rows.length })}</p>
              <Button size="sm" onClick={doImport}>{t('Import')}</Button>
            </div>
          )}
          <div>
            <Button size="sm" variant="outline" onClick={invite}>{t('Send invitations to pending people')}</Button>
          </div>
          {msg && <p className="text-sm">{msg}</p>}
          {list.length > 0 && <div className="overflow-x-auto rounded-md bg-card shadow-card"><table className="w-full text-sm [&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-start [&_th]:font-medium [&_th]:text-muted-foreground">
            <thead><tr className="text-start"><th>{t('Name')}</th><th>{t('Email')}</th><th>{t('Location')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{list.map((c) => <tr key={c.id} className="border-t"><td>{c.full_name}</td><td>{c.email}</td><td>{c.location}</td><td>{label(`person_${c.status}`)}</td></tr>)}</tbody>
          </table></div>}
        </div>
      )}
    </PlatformPage>
  );
}
