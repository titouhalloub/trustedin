import { Rows } from '@/components/motion';
import { useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppealForm } from '@/components/platform/AppealForm';
import { Field, LevelBar, LevelChoice, Loading, Panel, PlatformPage, SkillPicker, useApi, useSend, useT } from '@/components/platform/kit';
import { WRITTEN } from '@/lib/platform/languages';

export default function SkillsPage() {
  const { t, lang, label, skill, date, num } = useT();
  const { data, error, reload } = useApi('/api/v1/me/skills'); const tests = useApi('/api/v1/assessments?mine=1'); const guides = useApi('/api/v1/skills?guides=1');
  const { run, busy } = useSend(reload);
  const [open, setOpen] = useState(''); const [form, setForm] = useState<{ id: string | null; name: string; level: number; link: string }>({ id: null, name: '', level: 3, link: '' });
  const waiting = (tests.data?.attempts || []).filter((a: any) => ['invited', 'started'].includes(a.status));
  return (
    <PlatformPage title={t('Your skills')} description={t('Every level is worked out from proof. Tests and checks by others count most. Your own word counts a little.')}>
      {waiting.length > 0 && <Panel title={t('Tests waiting for you')}><Rows className="divide-y">{waiting.map((a: any) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium" dir="auto">{a.assessments.title}</span><span className="block text-[13px] text-muted-foreground">{[a.assessments.organizations?.name, a.jobs?.title, a.assessments.minutes && t('{n} minutes', { n: a.assessments.minutes })].filter(Boolean).join(' · ')}</span></span>
          <Button asChild size="sm"><Link href={`/assessments/${a.id}`}>{a.status === 'started' ? t('Continue') : t('Open')}</Link></Button></li>))}</Rows></Panel>}
      {!data ? <Loading error={error} /> : <>
        {data.skills.length === 0 && <Panel title={t('No skills yet')} text={t('Add your first skill below. You can also add skills and languages to your profile.')} />}
        {data.skills.length > 0 && <Panel title={t('Skill passport')} text={t('Open a skill to see the proof behind it.')}>
          <Rows className="divide-y">{data.skills.map((s: any) => (
            <li key={s.skill_id} className="py-3">
              <button type="button" aria-expanded={open === s.skill_id} onClick={() => setOpen(open === s.skill_id ? '' : s.skill_id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 text-start text-sm">
                <span className="min-w-40 flex-1 font-medium">{skill(data.names, s.skill_id)}{data.names[s.skill_id]?.status === 'proposed' && <Badge variant="secondary" className="ms-2">{t('New')}</Badge>}</span>
                <LevelBar level={s.level} /><span className="w-28 text-xs text-muted-foreground tabular-nums">{t('{n}% certain', { n: num(s.confidence * 100, 0) })}</span>
              </button>
              {s.conflict && <p className="mt-2 text-[13px] text-amber-700">{t('Two strong sources do not agree. A new test would settle it.')}</p>}
              {open === s.skill_id && <ul className="mt-3 space-y-2 rounded-md bg-muted/60 p-3">{s.evidence.map((e: any) => (
                <li key={e.id} className="space-y-1.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-medium">{label(e.source)}</span><span>{t('Level {n}', { n: num(e.level) })}</span><span className="text-muted-foreground">{[e.organizations?.name, date(e.observed_at), e.expires_at && t('counts until {date}', { date: date(e.expires_at) })].filter(Boolean).join(' · ')}</span>
                    {/^https:\/\//.test(e.proof_ref || '') && <a className="underline underline-offset-4" href={e.proof_ref} target="_blank" rel="noopener noreferrer nofollow">{t('See the work')}</a>}
                    {e.source === 'self' && <button type="button" className="text-muted-foreground underline underline-offset-4" disabled={busy} onClick={() => run('DELETE', `/api/v1/me/skills?id=${e.id}`, undefined, t('Removed'))}>{t('Remove')}</button>}</div>
                  {e.source !== 'self' && <AppealForm subject="skill" refId={e.id} />}
                </li>))}</ul>}
            </li>))}</Rows>
        </Panel>}
        <Panel title={t('Add a skill')} text={t('A link to your work helps people check it. It counts more once someone has reviewed it.')}>
          <form className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); if (await run('POST', '/api/v1/me/skills', { skill: form.id || form.name, level: form.level, link: form.link }, t('Skill added'))) setForm({ id: null, name: '', level: 3, link: '' }); }}>
            <Field label={t('Skill')}><SkillPicker label={t('Skill')} value={form.name} onPick={(s) => setForm({ ...form, id: s.id, name: s.name })} /></Field>
            <Field label={t('Your level')}><LevelChoice label={t('Your level')} value={form.level} onChange={(level) => setForm({ ...form, level })} /></Field>
            <Field label={t('Link to your work (optional)')}><input className="field w-full" type="url" dir="ltr" placeholder="https://" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} /></Field>
            <Button size="sm" disabled={busy || !form.name}>{t('Add')}</Button>
          </form>
          <details className="mt-4 text-[13px]"><summary className="cursor-pointer text-muted-foreground">{t('What the levels mean')}</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">{['skill', 'language'].map((kind) => <div key={kind}><p className="font-medium">{kind === 'skill' ? t('Skills') : t('Languages')}</p><ol className="mt-1 space-y-1 text-muted-foreground">{(guides.data?.guides || []).filter((g: any) => g.kind === kind && g.lang === (WRITTEN.includes(lang) ? lang : 'en')).map((g: any) => <li key={g.level}>{g.level} · {t(g.description)}</li>)}</ol></div>)}</div></details>
        </Panel>
        <div className="grid gap-6 sm:grid-cols-2">
          <Panel title={t('Trust Score')} text={t('How sure others can be that your profile is true. It is not a skill level and never changes your place in a list.')}><p className="text-2xl font-semibold tabular-nums">{num(data.trust?.total ?? null, 0)}</p><div className="mt-2 flex flex-wrap gap-4 text-[13px]"><Link className="underline underline-offset-4" href="/trust-report">{t('See the details')}</Link></div><div className="mt-2"><AppealForm subject="trust" /></div></Panel>
          <Panel title={t('Community')} text={t('Your network and activity, shown apart. It says nothing about trust or skill.')}><p className="text-2xl font-semibold tabular-nums">{num(data.community, 0)}<span className="text-sm font-normal text-muted-foreground"> / 100</span></p></Panel>
        </div>
      </>}
    </PlatformPage>
  );
}
