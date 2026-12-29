import { Rows } from '@/components/motion';
import { PlatformPage, useT } from '@/components/platform/kit';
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
  const { t, label } = useT();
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
    setMsg(r.ok ? okMsg : t(r.j.error || 'Something went wrong. Please try again.'));
    if (r.ok) { if (method === 'POST') setRef(''); load(org); }
  };

  return (
    <PlatformPage title={org ? t('{name}: team', { name: org.name }) : t('Team')} nav={<OrgNav />}>
      {!loaded ? <p>{t('Loading…')}</p> : !org ? <p>{t('Create an organization first (Overview tab).')}</p> : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">{t('Your role: {role}', { role: label(`role_${org.role}`) })}. {t('Owners and recruiters can edit boards, import and issue credentials. Viewers can only look.')}</p>
          {isOwner && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <input className="field w-72" placeholder={t('Profile link, @username or id')} aria-label={t('Profile link, username or id')} value={ref} onChange={(e) => setRef(e.target.value)} />
              <select className="field" value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('Role')}>
                <option value="recruiter">{t('Recruiter (can edit)')}</option>
                <option value="viewer">{t('Viewer (read-only)')}</option>
              </select>
              <Button size="sm" variant="outline" disabled={!ref.trim()} onClick={() => act('POST', { ref, role }, t('Teammate added.'))}>{t('Add teammate')}</Button>
            </div>
          )}
          {msg && <p className="mb-3 text-sm" role="status">{msg}</p>}
          <Rows className="divide-y rounded-md bg-card shadow-card">
            {members.filter((m) => m.status === 'approved').map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-medium">{m.name}{m.you ? ` (${t('you')})` : ''}</div>
                  <div className="text-sm text-muted-foreground">{m.username && <bdi>@{m.username}</bdi>}{m.headline ? ` · ${m.headline}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  {isOwner && m.role !== 'owner' ? (
                    <>
                      <select className="field" value={m.role} aria-label={t('Role of {name}', { name: m.name })}
                        onChange={(e) => act('PATCH', { user_id: m.user_id, role: e.target.value }, t('Role updated.'))}>
                        <option value="recruiter">{t('Recruiter')}</option>
                        <option value="viewer">{t('Viewer')}</option>
                      </select>
                      <Button size="sm" variant="outline" onClick={() => { if (confirm(t('Remove {name} from {organization}?', { name: m.name, organization: org.name }))) act('DELETE', { user_id: m.user_id }, t('Teammate removed.')); }}>{t('Remove')}</Button>
                    </>
                  ) : <span className="text-muted-foreground">{label(`role_${m.role}`)}</span>}
                </div>
              </li>
            ))}
          </Rows>
        </>
      )}
    </PlatformPage>
  );
}
