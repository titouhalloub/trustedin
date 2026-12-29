import { Rows } from '@/components/motion';
import { useState } from 'react';
import OrgNav from '@/components/org/OrgNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { area, Choice, Field, FitRange, LevelBar, LevelChoice, Loading, NoOrg, Panel, PlatformPage, SkillPicker, useApi, useOrg, useSend, useT } from '@/components/platform/kit';

function Person({ org, id }: { org: number; id: string }) {
  const { t, skill, num, date, label } = useT(); const { data, error, reload } = useApi(`/api/v1/org/people?org=${org}&person=${id}`); const { run, busy } = useSend(reload);
  const blank = { skill: '', name: '', level: 3, example: '' }; const [form, setForm] = useState(blank);
  if (!data) return <Loading error={error} />;
  return (
    <div className="space-y-5 rounded-md bg-muted/60 p-4">
      <div><h3 className="text-sm font-semibold">{t('Skills')}</h3>{data.skills.length === 0 ? <p className="text-sm text-muted-foreground">{t('No skills yet')}</p> : <Rows className="divide-y">{data.skills.map((s: any) => <li key={s.skill_id} className="flex flex-wrap items-center gap-4 py-2 text-sm"><span className="min-w-40 flex-1">{skill(data.names, s.skill_id)}</span><LevelBar level={s.level} /><span className="w-28 text-xs text-muted-foreground tabular-nums">{t('{n}% certain', { n: num(s.confidence * 100, 0) })}</span></li>)}</Rows>}</div>
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run('POST', '/api/v1/org/people', { action: 'manager_rating', organization_id: org, person: id, skill_id: form.skill, level: form.level, example: form.example }, t('Saved'))) setForm(blank); }}>
        <h3 className="text-sm font-semibold">{t('What you have seen as a manager')}</h3>
        <div className="grid gap-3 sm:grid-cols-2"><Field label={t('Skill')}><SkillPicker label={t('Skill')} value={form.name} allowNew={false} onPick={(s) => setForm({ ...form, skill: s.id!, name: s.name })} /></Field><Field label={t('Level')}><LevelChoice label={t('Level')} value={form.level} onChange={(level) => setForm({ ...form, level })} /></Field></div>
        <Field label={t('One real example')} hint={t('The person can read this and ask for a second look.')}><textarea className={`${area} min-h-16`} dir="auto" required minLength={10} maxLength={500} value={form.example} onChange={(e) => setForm({ ...form, example: e.target.value })} /></Field><Button size="sm" disabled={busy || !form.skill}>{t('Save')}</Button></form>
      {data.moves.length > 0 && <div><h3 className="text-sm font-semibold">{t('Open jobs inside the company')}</h3><Rows className="divide-y">{data.moves.map((m: any) => <li key={m.id} className="flex items-center justify-between gap-4 py-2 text-sm"><span dir="auto">{m.title}</span><FitRange low={m.low} high={m.high} /></li>)}</Rows></div>}
      {data.plans.length > 0 && <div><h3 className="text-sm font-semibold">{t('Learning plans')}</h3><Rows className="divide-y">{data.plans.map((p: any) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"><span>{skill(data.names, p.skill_id)}{p.due_on && <span className="text-[13px] text-muted-foreground"> · {t('by {date}', { date: date(p.due_on) })}</span>}</span><Badge variant="secondary">{label(`plan_${p.status}`)}</Badge></li>)}</Rows></div>}
      {data.onboarding && <p className="text-[13px]">{t('First 90 days: {n} of {total} steps done', { n: data.onboarding.tasks.filter((x: any) => x.done).length, total: data.onboarding.tasks.length })}</p>}
    </div>
  );
}
export default function PeoplePage() {
  const { t, role, date, label } = useT(); const { org, none, error: orgError } = useOrg(); const { data, error, reload } = useApi(org ? `/api/v1/org/people?org=${org.id}` : null); const { run, busy } = useSend(reload);
  const [open, setOpen] = useState(''); const [teams, setTeams] = useState<Record<string, string>>({}); const [group, setGroup] = useState({ name: '', kind: 'internship', starts_on: '', ends_on: '' });
  const patch = (person: string, change: any) => run('PATCH', '/api/v1/org/people', { organization_id: org!.id, person, ...change });
  return (
    <PlatformPage title={t('People')} description={t('Give each person a role. You see someone’s skills only after they agree.')} nav={<OrgNav />}>
      {none ? <NoOrg /> : !data ? <Loading error={error || orgError} /> : <>
        <Panel title={t('Linked to your organization')}>{data.people.length === 0 ? <p className="text-sm text-muted-foreground">{t('Nobody yet. Ask people for a link from the hiring board.')}</p> : <Rows className="divide-y">{data.people.map((p: any) => <li key={p.id} className="space-y-3 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-3"><span className="min-w-40 flex-1 font-medium"><bdi>{p.name}</bdi></span>
            <Choice label={t('Relation')} value={p.relation} onChange={(relation) => patch(p.id, { relation })} options={['candidate', 'employee'].map((v) => [v, label(v)])} />
            {p.relation === 'employee' && <><Choice label={t('Role')} value={p.role_profile_id || ''} onChange={(role_profile_id) => patch(p.id, { role_profile_id: role_profile_id || null })} options={[['', t('No role yet')], ...data.roles.map((r: any) => [r.id, role(r)] as [string, string])]} /><input className="field w-32" dir="auto" placeholder={t('Team')} aria-label={t('Team')} value={teams[p.id] ?? p.team ?? ''} onChange={(e) => setTeams({ ...teams, [p.id]: e.target.value })} onBlur={() => teams[p.id] !== undefined && teams[p.id] !== (p.team ?? '') && patch(p.id, { team: teams[p.id] })} />
              {p.agreed ? <Button size="sm" variant="outline" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? '' : p.id)}>{t('Skills')}</Button> : <Badge variant="secondary">{t('Has not agreed yet')}</Badge>}</>}</div>
          {open === p.id && p.agreed && <Person org={org!.id} id={p.id} />}</li>)}</Rows>}</Panel>
        <Panel title={t('Groups for students and new starters')} text={t('Follow internships, graduate years and school groups together.')}>
          {data.cohorts.length > 0 && <Rows className="mb-4 divide-y">{data.cohorts.map((c: any) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium" dir="auto">{c.name}</span><span className="block text-[13px] text-muted-foreground">{[label(c.kind), c.starts_on && date(c.starts_on), t('People: {n}', { n: c.cohort_members.length })].filter(Boolean).join(' · ')}</span></span><Choice label={t('Add a person')} value="" onChange={(person) => person && run('POST', '/api/v1/org/people', { action: 'cohort_member', organization_id: org!.id, cohort_id: c.id, person }, t('Added'))} options={[['', t('Add a person')], ...data.people.filter((p: any) => !c.cohort_members.some((m: any) => m.person_id === p.id)).map((p: any) => [p.id, p.name] as [string, string])]} /></li>)}</Rows>}
          <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (await run('POST', '/api/v1/org/people', { action: 'cohort', organization_id: org!.id, ...group }, t('Group made'))) setGroup({ ...group, name: '' }); }}><Field label={t('Name')}><input className="field" dir="auto" required minLength={3} value={group.name} onChange={(e) => setGroup({ ...group, name: e.target.value })} /></Field><Field label={t('Type')}><Choice label={t('Type')} value={group.kind} onChange={(kind) => setGroup({ ...group, kind })} options={['internship', 'graduate', 'school'].map((v) => [v, label(v)])} /></Field><Field label={t('Starts')}><input className="field" type="date" value={group.starts_on} onChange={(e) => setGroup({ ...group, starts_on: e.target.value })} /></Field><Field label={t('Ends')}><input className="field" type="date" value={group.ends_on} onChange={(e) => setGroup({ ...group, ends_on: e.target.value })} /></Field><Button size="sm" disabled={busy}>{t('Make a group')}</Button></form></Panel></>}
    </PlatformPage>
  );
}
