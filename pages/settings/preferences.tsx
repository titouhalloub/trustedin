import { Rows } from '@/components/motion';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Choice, Field, Loading, Panel, PlatformPage, useApi, useSend, useT } from '@/components/platform/kit';

const LISTS = ['roles', 'places', 'work_types', 'shifts', 'work_countries', 'licences'] as const;
export default function PreferencesPage() {
  const { t, label } = useT(); const { data, error, reload } = useApi('/api/v1/me/preferences'); const { run, busy } = useSend(reload);
  const [form, setForm] = useState<any>(null);
  useEffect(() => { if (data && !form) { const p = data.preferences || {}; setForm({ remote: 'any', pay_period: '', pay_currency: '', min_pay: '', available_from: '', early_career: false, ...p, ...Object.fromEntries(LISTS.map((key) => [key, (p[key] || []).join(', ')])) }); } }, [data, form]);
  const set = (key: string, value: any) => setForm({ ...form, [key]: value });
  const input = (key: string, title: string, hint: string) => <Field label={title} hint={hint}><input className="field w-full" dir="auto" value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} /></Field>;
  const agree = (key: string, body: any, title: string, text: string) => <li key={key} className="py-3"><label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={!!data.consents[key]} disabled={busy} onChange={(e) => run('PATCH', '/api/v1/me/preferences', { ...body, granted: e.target.checked }, t('Saved'))} /><span className="text-sm"><span className="font-medium">{title}</span><span className="block text-[13px] text-muted-foreground">{text}</span></span></label></li>;
  const answer = (key: string, title: string, values: string[]) => <Field label={title}><Choice label={title} className="w-full" value={data.fairness?.[key] || ''} onChange={(value) => run('PATCH', '/api/v1/me/preferences', { fairness: { ...data.fairness, [key]: value } }, t('Saved'))} options={[['', t('Prefer not to say')], ...values.map((value) => [value, label(value)] as [string, string])]} /></Field>;
  return (
    <PlatformPage title={t('What I want and what I agree to')} back={{ href: '/settings', label: t('Settings') }}>
      {!data || !form ? <Loading error={error} /> : <>
        <Panel title={t('The job I want')} text={t('Used to suggest jobs and to show how well a job suits you. Separate several answers with commas.')}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('PUT', '/api/v1/me/preferences', { ...form, ...Object.fromEntries(LISTS.map((key) => [key, String(form[key]).split(/[,،]/).map((x) => x.trim())])) }, t('Saved')); }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {input('roles', t('Roles'), t('Customer support, sales'))}{input('places', t('Places'), t('Algiers, Oran'))}
              <Field label={t('Where I work')}><Choice label={t('Where I work')} className="w-full" value={form.remote} onChange={(v) => set('remote', v)} options={['any', 'remote', 'hybrid', 'on-site'].map((v) => [v, label(`remote_${v}`)])} /></Field>
              {input('work_types', t('Kind of contract'), t('Full-time, Contract'))}{input('shifts', t('Shifts I can work'), t('day, evening, night'))}{input('work_countries', t('Countries where I may work'), t('DZ, FR'))}{input('licences', t('Licences I hold'), t('Driving licence'))}
              <Field label={t('Lowest pay I accept')}><input className="field w-full" type="number" min={0} value={form.min_pay ?? ''} onChange={(e) => set('min_pay', e.target.value)} /></Field>
              <Field label={t('Currency')}><input className="field w-full" maxLength={3} placeholder="DZD" value={form.pay_currency ?? ''} onChange={(e) => set('pay_currency', e.target.value)} /></Field>
              <Field label={t('Pay is per')}><Choice label={t('Pay is per')} className="w-full" value={form.pay_period || ''} onChange={(v) => set('pay_period', v)} options={[['', '–'], ...['hourly', 'monthly', 'annual'].map((v) => [v, label(v)] as [string, string])]} /></Field>
              <Field label={t('I can start on')}><input className="field w-full" type="date" value={form.available_from ?? ''} onChange={(e) => set('available_from', e.target.value)} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.early_career} onChange={(e) => set('early_career', e.target.checked)} />{t('I am a student or at the start of my career')}</label>
            <Button size="sm" disabled={busy}>{t('Save')}</Button></form></Panel>
        <Panel title={t('What I agree to')} text={t('Everything is off until you switch it on. You can take it back at any time and it stops at once.')}><Rows className="divide-y">
          {agree('matching', { purpose: 'matching' }, t('Let recruiters find me for jobs I did not apply to'), t('They see your name, your headline and how your skills fit the job.'))}
          {data.employers.filter((e: any) => e.relation === 'employee').map((e: any) => agree(`development:${e.id}`, { purpose: 'development', organization_id: e.id }, t('Let {name} use my skills to plan training and career moves', { name: e.name }), t('It may not be used for dismissal or pay.')))}
          {agree('fairness', { purpose: 'fairness' }, t('Count my answers below in fairness checks'), t('Only totals are shown, never your answer. Switching it off deletes your answers.'))}
          {agree('research', { purpose: 'research' }, t('Use my results without my name to improve the scoring'), t('Only totals are used.'))}</Rows></Panel>
        {data.consents.fairness && <Panel title={t('For fairness checks only')} text={t('Every answer is optional. Recruiters never see them.')}><div className="grid gap-4 sm:grid-cols-3">{answer('gender', t('Gender'), ['woman', 'man', 'other'])}{answer('age_band', t('Age'), ['under_30', '30_49', '50_plus'])}{answer('disability', t('Disability'), ['yes', 'no'])}</div></Panel>}
      </>}
    </PlatformPage>
  );
}
