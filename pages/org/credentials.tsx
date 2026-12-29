import { PlatformPage, useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import OrgNav from '@/components/org/OrgNav';
import { TEMPLATE_LANGUAGES } from '@/lib/roleTemplates';

type Org = { id: number; name: string; role: string };

export default function OrgCredentials() {
  const { t, label } = useT();
  const [org, setOrg] = useState<Org | null>(null);
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({ imported_id: '', kind: 'language', title: '', level: '', detail: '' });

  const load = async (id: number) => { const r = await fetch(`/api/org/credentials?org=${id}`); if (r.ok) setData(await r.json()); };
  useEffect(() => {
    fetch('/api/org/mine').then((r) => r.json()).then((j: Org[]) => { if (j[0]) { setOrg(j[0]); load(j[0].id); } else setMsg('You have no organization yet. Create one on the Overview tab first.'); });
  }, []);

  const call = async (url: string, init: RequestInit) => { const r = await fetch(url, init); return { ok: r.ok, j: await r.json() }; };
  const requestPartner = async () => {
    const { ok, j } = await call('/api/org/partner-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id: org!.id }) });
    setMsg(ok ? 'Request sent. A Trustedin admin will review it.' : j.error); if (ok) load(org!.id);
  };
  const [contact, setContact] = useState('');
  const saveContact = async () => {
    const { ok, j } = await call('/api/org/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id: org!.id, contact_email: contact }) });
    setMsg(ok ? 'Contact email saved.' : j.error);
  };
  const issue = async () => {
    const { ok, j } = await call('/api/org/credentials', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organization_id: org!.id, ...f }) });
    setMsg(ok ? 'Credential issued.' : j.error); if (ok) { setF({ ...f, title: '', level: '', detail: '' }); load(org!.id); }
  };
  const revoke = async (id: string) => { const { ok, j } = await call(`/api/org/credentials?org=${org!.id}&id=${id}`, { method: 'DELETE' }); setMsg(ok ? 'Revoked.' : j.error); if (ok) load(org!.id); };

  if (!org || !data) return <PlatformPage title={t('Partner credentials')} nav={<OrgNav />}><p className="text-sm">{t(msg || 'Loading…')}</p></PlatformPage>;
  return (
    <PlatformPage title={t('{name}: partner credentials', { name: org.name })} nav={<OrgNav />}>
      {org.role === 'owner' && (
        <div className="mb-6 flex items-center gap-2 text-sm">
          <input className="field flex-1" placeholder={t('Contact email shown on shared profiles')} aria-label={t('Contact email shown on shared profiles')} value={contact} onChange={(e) => setContact(e.target.value)} />
          <Button size="sm" variant="outline" onClick={saveContact}>{t('Save')}</Button>
        </div>
      )}
      {data.partner_status === 'approved' ? (
        <div className="space-y-3 rounded-md bg-card p-5 shadow-card">
          <p className="text-sm text-muted-foreground">{t('Credentials appear as “assessed by {name}” and count in recruiter search. Only people who claimed their profile through your invitation, or accepted your link request from the hiring board, can receive one. A placement also counts as an employer confirmation.', { name: org.name })}</p>
          <select className="field" aria-label={t('Person')} value={f.imported_id} onChange={(e) => setF({ ...f, imported_id: e.target.value })}>
            <option value="">{t('Select person…')}</option>
            {data.claimed.map((c: any) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </select>{' '}
          <select className="field" aria-label={t('Type')} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, title: '', level: '' })}>
            {['language', 'skill', 'assessment', 'placement'].map((k) => <option key={k} value={k}>{label(`credential_${k}`)}</option>)}
          </select>
          <div className="flex gap-2">
            {f.kind === 'language' ? (
              <>
                <select className="field flex-1" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label={t('Language')}>
                  <option value="">{t('Select language…')}</option>
                  {TEMPLATE_LANGUAGES.map((l) => <option key={l} value={l}>{t(l)}</option>)}
                </select>
                <select className="field w-28" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} aria-label={t('Level')}>
                  <option value="">{t('Level…')}</option>
                  {['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Native'].map((l) => <option key={l} value={l}>{t(l)}</option>)}
                </select>
              </>
            ) : (
              <>
                <input className="field flex-1" aria-label={t('Title')} placeholder={t('Title (e.g. Customer support assessment)')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
                <input className="field w-24" placeholder={t('Level')} aria-label={t('Level')} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} />
              </>
            )}
          </div>
          <input className="field w-full" placeholder={t('Detail (optional)')} aria-label={t('Detail')} value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} />
          <Button size="sm" onClick={issue}>{t('Issue credential')}</Button>
        </div>
      ) : data.partner_status === 'requested' ? (
        <p>{t('Your partner request is pending review.')}</p>
      ) : (
        <div className="space-y-2">
          <p>{t('Only approved partners can issue credentials.')}{data.partner_status === 'rejected' && <> {t('Your last request was declined.')}</>}</p>
          {org.role === 'owner' && <Button size="sm" onClick={requestPartner}>{t('Request partner approval')}</Button>}
        </div>
      )}
      {msg && <p className="text-sm">{t(msg)}</p>}
      {data.credentials.length > 0 && <div className="mt-6 overflow-x-auto rounded-md bg-card shadow-card"><table className="w-full text-sm [&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-start [&_th]:font-medium [&_th]:text-muted-foreground">
        <thead><tr className="text-start"><th>{t('Person')}</th><th>{t('Type')}</th><th>{t('Credential')}</th><th /></tr></thead>
        <tbody>{data.credentials.map((c: any) => (
          <tr key={c.id} className="border-t"><td>{c.candidate_name}</td><td>{label(`credential_${c.kind}`)}</td><td>{c.title}{c.level ? ` (${c.level})` : ''}</td>
            <td>{data.partner_status === 'approved' && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => revoke(c.id)}>{t('Revoke')}</Button>}</td></tr>
        ))}</tbody>
      </table></div>}
    </PlatformPage>
  );
}
