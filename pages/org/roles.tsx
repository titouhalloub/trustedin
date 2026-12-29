import { Rows } from '@/components/motion';
import { useState } from 'react';
import OrgNav from '@/components/org/OrgNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Loading, NeedsEditor, NoOrg, Panel, PlatformPage, useApi, useOrg, useSend, useT, type NeedRow } from '@/components/platform/kit';

export default function RolesPage() {
  const { t, role, skill } = useT(); const { org, none, error: orgError } = useOrg(); const { data, error, reload } = useApi(org ? `/api/v1/org/roles?org=${org.id}` : null); const { run, busy } = useSend(reload);
  const [edit, setEdit] = useState<{ id?: string; name: string; rows: NeedRow[] } | null>(null);
  const start = (r: any, copy: boolean) => { setEdit({ id: copy ? undefined : r.id, name: role(r), rows: r.role_requirements.map((n: any) => ({ ...n, name: '', min_level: Number(n.min_level) })) }); window.scrollTo({ top: 0 }); };
  const list = (own: boolean) => data.roles.filter((r: any) => !!r.organization_id === own);
  const show = (r: any) => <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"><span className="min-w-0 flex-1"><span className="font-medium" dir="auto">{role(r)}</span><span className="mt-1 flex flex-wrap gap-1.5">{r.role_requirements.map((n: any) => <Badge key={n.skill_id} variant={n.must_have ? 'info' : 'secondary'}>{skill(data.names, n.skill_id)} {Number(n.min_level)}</Badge>)}</span></span><span className="flex gap-2">{r.organization_id ? <><Button size="sm" variant="outline" onClick={() => start(r, false)}>{t('Change')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(t('Remove this role?')) && run('DELETE', `/api/v1/org/roles?org=${org!.id}&id=${r.id}`, undefined, t('Removed'))}>{t('Remove')}</Button></> : <Button size="sm" variant="outline" onClick={() => start(r, true)}>{t('Copy and change')}</Button>}</span></li>;
  return (
    <PlatformPage title={t('Roles')} description={t('What each role in your company needs. Used for matching, training and planning.')} nav={<OrgNav />} actions={data && !edit && <Button size="sm" onClick={() => setEdit({ name: '', rows: [] })}>{t('New role')}</Button>}>
      {none ? <NoOrg /> : !data ? <Loading error={error || orgError} /> : <>
        {edit && <Panel title={edit.id ? t('Change the role') : t('New role')}><Field label={t('Name')} className="mb-4 max-w-sm"><input className="field w-full" dir="auto" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><NeedsEditor value={edit.rows} names={data.names} onChange={(rows) => setEdit({ ...edit, rows })} /><div className="mt-4 flex gap-2"><Button size="sm" disabled={busy || edit.name.trim().length < 2 || !edit.rows.length} onClick={async () => { if (await run('PUT', '/api/v1/org/roles', { organization_id: org!.id, id: edit.id, name: edit.name, requirements: edit.rows }, t('Saved'))) setEdit(null); }}>{t('Save')}</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>{t('Cancel')}</Button></div></Panel>}
        <Panel title={t('Your roles')}>{list(true).length === 0 ? <p className="text-sm text-muted-foreground">{t('No own roles yet. Copy a shared one to start quickly.')}</p> : <Rows className="divide-y">{list(true).map(show)}</Rows>}</Panel>
        <Panel title={t('Shared roles')}><Rows className="divide-y">{list(false).map(show)}</Rows></Panel></>}
    </PlatformPage>
  );
}
