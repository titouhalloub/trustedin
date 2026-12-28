import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Button } from '@/components/ui/button';
import { JobTabs } from '@/components/platform/JobTabs';
import { Choice, Field, Loading, NeedsEditor, Panel, PlatformPage, useApi, useSend, useT, type NeedRow, type Names } from '@/components/platform/kit';
import RecruiterDashboardLayout from '../../RecruiterDashboardLayout';

export default function RequirementsPage() {
  const { t, role } = useT(); const id = useRouter().query.id as string | undefined;
  const { data, error } = useApi(id ? `/api/v1/jobs/${id}/requirements` : null); const { run, busy } = useSend();
  const [rowsNow, setRows] = useState<NeedRow[] | null>(null); const [names, setNames] = useState<Names>({}); const [rules, setRules] = useState<any>({}); const [internal, setInternal] = useState(false); const [from, setFrom] = useState('');
  useEffect(() => {
    if (!data || rowsNow) return;
    const r = data.job.fixed_rules || {};
    setNames(data.names); setInternal(!!data.job.internal_only); setRules({ work_country: r.work_country || '', licence: r.licence || '', shifts: (r.shifts || []).join(', '), places: (r.places || []).join(', '), remote: !!r.remote });
    setRows(data.requirements.map((need: any) => ({ ...need, name: '', min_level: Number(need.min_level) })));
  }, [data, rowsNow]);
  const draft = async (body: any) => { const answer = await run('POST', `/api/v1/jobs/${id}/requirements`, body, t('Draft ready. Check every line before you save.')); if (answer?.draft) { setNames({ ...names, ...answer.names }); setRows(answer.draft.map((row: any) => ({ name: '', ...row }))); } };
  const split = (value: string) => value.split(/[,،]/).map((x) => x.trim()).filter(Boolean);
  const input = (key: string, title: string, hint: string) => <Field label={title} hint={hint}><input className="field w-full" dir="auto" value={rules[key] || ''} onChange={(e) => setRules({ ...rules, [key]: e.target.value })} /></Field>;
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={data?.job.title || t('Skills needed')} back={{ href: '/recruiter/jobs', label: t('Jobs') }} nav={id && <JobTabs id={id} current="requirements" />}>
        {!data || !rowsNow ? <Loading error={error} /> : <>
          <Panel title={t('Start from a draft')} text={t('A draft only fills in the list below. Nothing is saved until you have checked it.')}>
            <div className="flex flex-wrap gap-2"><Choice label={t('Role')} value={from} onChange={setFrom} options={[['', t('Choose a role')], ...data.roles.map((r: any) => [r.id, role(r)] as [string, string])]} /><Button size="sm" variant="outline" disabled={!from || busy} onClick={() => draft({ role_profile_id: from })}>{t('Use this role')}</Button>
              {data.can_draft && <Button size="sm" variant="outline" disabled={busy} onClick={() => draft({})}>{t('Suggest from the advert with AI')}</Button>}</div></Panel>
          <Panel title={t('Skills needed')} text={t('Four to eight skills work best. A must-have skill has to be proven before you can make an offer.')}><NeedsEditor value={rowsNow} onChange={setRows} names={names} /></Panel>
          <Panel title={t('Fixed conditions')} text={t('These are shown as yes, no or not known. They never remove anyone by themselves.')}>
            <div className="grid gap-4 sm:grid-cols-2">{input('work_country', t('Right to work in'), t('Country, for example DZ'))}{input('licence', t('Licence'), t('For example a driving licence'))}{input('shifts', t('Shifts'), t('day, evening, night'))}{input('places', t('Places'), t('Algiers, Oran'))}</div>
            <div className="mt-4 space-y-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={!!rules.remote} onChange={(e) => setRules({ ...rules, remote: e.target.checked })} />{t('Can be done remotely')}</label>
              {data.job.organization_id && <label className="flex items-center gap-2"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />{t('Only for people who already work here')}</label>}</div></Panel>
          <Button disabled={busy || !rowsNow.length} onClick={() => run('PUT', `/api/v1/jobs/${id}/requirements`, { requirements: rowsNow, internal_only: internal, rules: { ...rules, shifts: split(rules.shifts || ''), places: split(rules.places || '') } }, t('Saved'))}>{t('Save')}</Button></>}
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
}
