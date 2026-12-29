import { Rows } from '@/components/motion';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppealAnswer } from '@/components/platform/AppealAnswer';
import { Choice, Loading, Panel, PlatformPage, SkillPicker, useApi, useSend, area, useT } from '@/components/platform/kit';
import { LANGUAGE_OPTIONS, dirOf } from '@/lib/platform/languages';

/** Machine translations wait here until a person has read them. */
function LanguagePanel() {
  const { t, num } = useT(); const [lang, setLang] = useState(''); const [edits, setEdits] = useState<Record<string, string>>({});
  const all = useApi('/api/v1/texts?review=1'); const list = useApi(lang ? `/api/v1/texts?review=1&lang=${lang}` : null); const { run, busy } = useSend(() => { list.reload(); all.reload(); });
  const name = (code: string) => LANGUAGE_OPTIONS.find(([key]) => key === code)?.[1] || code;
  return (
    <Panel title={t('Languages')} text={t('Machine translations stay marked until someone has read them. Start with texts about consent and decisions.')}>
      {all.error ? <Loading error={all.error} /> : !all.data?.languages.length ? <p className="text-sm text-muted-foreground">{t('Nobody has used another language yet.')}</p> : <div className="space-y-3">
        <Choice label={t('Language')} value={lang} onChange={setLang} options={[['', t('Choose a language')], ...all.data.languages.map((l: any): [string, string] => [l.lang, `${name(l.lang)}: ${t('{n} to read', { n: num(l.unchecked) })}`])]} />
        {lang && list.data && <Rows className="divide-y">{list.data.rows.map((row: any) => <li key={row.key} className="space-y-2 py-3 text-sm"><p>{row.key}</p><textarea className={area} dir={dirOf(lang)} lang={lang} aria-label={row.key} value={edits[row.key] ?? row.text} onChange={(e) => setEdits({ ...edits, [row.key]: e.target.value })} /><Button size="sm" variant="outline" disabled={busy} onClick={() => run('PATCH', `/api/v1/texts?lang=${lang}`, { key: row.key, text: edits[row.key] ?? row.text }, t('Saved'))}>{t('This is right')}</Button></li>)}</Rows>}
      </div>}
    </Panel>
  );
}

export default function AdminPlatformPage() {
  const { t, skill, num, date, label } = useT(); const { data, error, reload } = useApi('/api/v1/admin'); const { run, busy } = useSend(reload); const [joining, setJoining] = useState('');
  const patch = (body: any, done?: string) => run('PATCH', '/api/v1/admin', body, done || t('Saved')); const none = <p className="text-sm text-muted-foreground">{t('Nothing waiting.')}</p>;
  return (
    <PlatformPage title={t('Platform control')} description={t('New skills, second looks, complaints, failed work and the scores being tested.')} back={{ href: '/admin', label: t('Admin') }}>
      {!data ? <Loading error={error} /> : <>
        <dl className="grid gap-px overflow-hidden rounded-md bg-border shadow-card sm:grid-cols-4">{[[t('Known skills'), num(data.skills)], [t('Pieces of proof'), num(data.evidence)], [t('Proof on known skills'), data.mapped === null ? '–' : `${num(data.mapped)}%`], [t('Work waiting'), num(data.waiting)]].map(([name, value]) => <div key={name} className="bg-card p-4"><dt className="text-[13px] text-muted-foreground">{name}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}</dl>
        <Panel title={t('Requests for a second look')}>{data.appeals.length === 0 ? none : <Rows className="divide-y">{data.appeals.map((a: any) => <AppealAnswer key={a.id} appeal={a} busy={busy} onAnswer={(status, answer) => patch({ type: 'appeal', id: a.id, status, answer }, t('Answer sent'))} />)}</Rows>}</Panel>
        <Panel title={t('Complaints about employers')} text={t('Only complaints you agree with are counted on the employer page.')}>{data.complaints.length === 0 ? none : <Rows className="divide-y">{data.complaints.map((c: any) => <li key={c.id} className="space-y-2 py-3 text-sm"><p><span className="font-medium" dir="auto">{c.organizations?.name}</span> · {label(c.kind === 'other' ? 'other_problem' : c.kind)} · <span className="text-muted-foreground">{date(c.created_at)}</span></p><p dir="auto" className="whitespace-pre-wrap">{c.detail}</p><div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => patch({ type: 'complaint', id: c.id, status: 'upheld' })}>{t('Agree')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ type: 'complaint', id: c.id, status: 'dismissed' })}>{t('Dismiss')}</Button></div></li>)}</Rows>}</Panel>
        <Panel title={t('New skills from members')} text={t('Accept real skills. Join a skill with an existing one when they mean the same.')}>{data.proposed.length === 0 ? none : <Rows className="divide-y">{data.proposed.map((s: any) => <li key={s.id} className="space-y-2 py-2.5 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><span className="font-medium" dir="auto">{skill(data.names, s.id)}</span><span className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ type: 'skill', id: s.id, action: 'approve' })}>{t('Accept')}</Button><Button size="sm" variant="outline" onClick={() => setJoining(joining === s.id ? '' : s.id)}>{t('Join with…')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => patch({ type: 'skill', id: s.id, action: 'retire' })}>{t('Reject')}</Button></span></div>{joining === s.id && <div className="max-w-sm"><SkillPicker allowNew={false} label={t('Join with…')} onPick={(into) => { setJoining(''); patch({ type: 'skill', id: s.id, action: 'merge', into: into.id }); }} /></div>}</li>)}</Rows>}</Panel>
        <Panel title={t('Trust Score: today beside the new one')} text={t('The new score is worked out in the background. Members still see today’s score.')}>{data.trust ? <p className="text-sm">{t('{members} members compared. Average change {average}. {up} would go up, {down} would go down.', { members: num(data.trust.members), average: num(data.trust.average), up: num(data.trust.up), down: num(data.trust.down) })}</p> : <p className="text-sm text-muted-foreground">{t('No comparison yet.')}</p>}<Rows className="mt-3 divide-y">{data.models.map((m: any) => <li key={`${m.kind}${m.version}`} className="flex flex-wrap items-center gap-3 py-2 text-sm"><span className="font-medium">{m.kind} {m.version}</span><Badge variant={m.status === 'active' ? 'success' : 'secondary'}>{m.status}</Badge><span className="text-[13px] text-muted-foreground">{m.notes}</span></li>)}</Rows></Panel>
        <LanguagePanel />
        <Panel title={t('Failed work')}>{data.failed.length === 0 ? none : <Rows className="divide-y">{data.failed.map((e: any) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0"><span className="font-medium">{e.type}</span><span className="block break-words text-[13px] text-muted-foreground">{e.last_error}</span></span><Button size="sm" variant="outline" disabled={busy} onClick={() => patch({ type: 'event', id: e.id })}>{t('Try again')}</Button></li>)}</Rows>}</Panel></>}
    </PlatformPage>
  );
}
