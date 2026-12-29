import { Rows } from '@/components/motion';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { JobTabs } from '@/components/platform/JobTabs';
import { area, Choice, Field, FitRange, Loading, Panel, PlatformPage, RuleList, SkillLines, useApi, useSend, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from '../../RecruiterDashboardLayout';

type Question = { id?: string; skill_id: string; text: string; good: string; weak: string };
function Kit({ data, url, onSaved }: { data: any; url: string; onSaved: () => void }) {
  const { t, skill } = useT(); const { run, busy } = useSend(onSaved);
  const first = data.requirements[0]?.skill_id || '';
  const [questions, setQuestions] = useState<Question[]>(data.kit?.questions || data.requirements.slice(0, 6).map((need: any) => ({ skill_id: need.skill_id, text: '', good: '', weak: '' })));
  const set = (i: number, change: Partial<Question>) => setQuestions(questions.map((q, n) => (n === i ? { ...q, ...change } : q)));
  const box = (i: number, key: 'text' | 'good' | 'weak', title: string) => <Field label={title}><textarea className={`${area} min-h-16`} dir="auto" value={questions[i][key]} onChange={(e) => set(i, { [key]: e.target.value })} /></Field>;
  if (data.kit_locked) return <Panel title={t('Interview questions')} text={t('Interviews have started. Everyone gets the same questions, so they can no longer change.')}><ol className="list-decimal space-y-2 ps-5 text-sm">{questions.map((q, i) => <li key={q.id || i}><bdi>{q.text}</bdi><span className="block text-[13px] text-muted-foreground">{skill(data.names, q.skill_id)}</span></li>)}</ol></Panel>;
  return (
    <Panel title={t('Interview questions')} text={t('Everyone gets the same questions, in the same order. They are fixed once the first interview has started.')}>
      {!first ? <p className="text-sm text-muted-foreground">{t('Add the skills this job needs first.')}</p> : <>
        <ol className="space-y-5">{questions.map((q, i) => <li key={q.id || i} className="space-y-3 border-b pb-5"><div className="flex flex-wrap items-center justify-between gap-2"><Choice label={t('Skill')} value={q.skill_id} onChange={(skill_id) => set(i, { skill_id })} options={data.requirements.map((need: any) => [need.skill_id, skill(data.names, need.skill_id)] as [string, string])} /><Button size="sm" variant="ghost" onClick={() => setQuestions(questions.filter((_, n) => n !== i))}>{t('Remove')}</Button></div>
          {box(i, 'text', t('Question'))}<div className="grid gap-3 sm:grid-cols-2">{box(i, 'good', t('A strong answer'))}{box(i, 'weak', t('A weak answer'))}</div></li>)}</ol>
        <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setQuestions([...questions, { skill_id: first, text: '', good: '', weak: '' }])}>{t('Add a question')}</Button><Button size="sm" disabled={busy || !questions.length} onClick={() => run('POST', url, { action: 'kit', questions }, t('Saved'))}>{t('Save questions')}</Button></div></>}
    </Panel>
  );
}

function Interview({ data, url, onSaved }: { data: any; url: string; onSaved: () => void }) {
  const { t, skill, num } = useT(); const { run, busy } = useSend(onSaved);
  const [ratings, setRatings] = useState<Record<string, { score: number; note: string }>>({}); const [talked, setTalked] = useState(false); const [agreed, setAgreed] = useState<Record<string, string>>({});
  useEffect(() => { setRatings(data.my_card?.ratings || {}); }, [data.person.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const person = data.person.id; const done = data.my_card?.submitted; const questions: any[] = data.kit?.questions || [];
  const send = (submit: boolean) => run('POST', url, { action: 'scorecard', person, ratings, submit }, submit ? t('Scores handed in') : t('Saved'));
  if (!questions.length) return <Panel title={t('Interview')} text={t('Write the interview questions first.')} />;
  if (done) return (
    <Panel title={t('Interview')} text={data.submitted < 2 ? t('Your scores are in. A second person needs to hand in theirs.') : t('All scores side by side. Talk about the ones that are far apart.')}>
      <Rows className="divide-y">{questions.map((q) => { const line = data.panel.summary.find((x: any) => x.id === q.id); return <li key={q.id} className="space-y-1.5 py-3 text-sm"><p dir="auto" className="font-medium">{q.text}</p><p className="text-[13px] text-muted-foreground">{skill(data.names, q.skill_id)}{line?.mean ? ` · ${t('average {n}', { n: num(line.mean) })}` : ''}</p>
        {data.panel.cards.map((card: any, i: number) => <p key={i} className="text-[13px]"><span className="font-medium" dir="auto">{card.name}</span>: {num(card.ratings[q.id]?.score)} · <span dir="auto">{card.ratings[q.id]?.note}</span></p>)}
        {line?.discuss && !data.result_saved && <div className="flex flex-wrap items-center gap-2"><Badge variant="warning">{t('Talk about this')}</Badge><Choice label={t('Score you agree on')} value={agreed[q.id] || ''} onChange={(v) => setAgreed({ ...agreed, [q.id]: v })} options={[['', t('Score you agree on')], ...[1, 2, 3, 4, 5].map((n) => [String(n), String(n)] as [string, string])]} /></div>}</li>; })}</Rows>
      {data.result_saved ? <p className="mt-3 text-sm">{t('The interview result is already saved.')}</p> : data.submitted >= 2 && <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">{data.panel.summary.some((x: any) => x.discuss) && <label className="flex items-center gap-2"><input type="checkbox" checked={talked} onChange={(e) => setTalked(e.target.checked)} />{t('We have talked about the differences')}</label>}<Button size="sm" disabled={busy} onClick={() => run('POST', url, { action: 'interview_result', person, discussed: talked, agreed: Object.fromEntries(Object.entries(agreed).filter(([, v]) => v).map(([k, v]) => [k, Number(v)])) }, t('Interview result saved'))}>{t('Save the interview result')}</Button></div>}
    </Panel>
  );
  if (data.result_saved) return <Panel title={t('Interview')} text={t('The interview result is already saved.')} />;
  return (
    <Panel title={t('Your interview scores')} text={t('Score alone first. You see what the others wrote once you have handed in yours. {n} handed in so far.', { n: data.submitted })}>
      <ol className="space-y-4">{questions.map((q, i) => <li key={q.id} className="space-y-2 border-b pb-4 text-sm"><p dir="auto" className="font-medium">{i + 1}. {q.text}</p>{(q.good || q.weak) && <p dir="auto" className="text-[13px] text-muted-foreground">{q.good && `5: ${q.good}`}{q.good && q.weak && ' · '}{q.weak && `1: ${q.weak}`}</p>}
        <div className="flex gap-1.5" role="radiogroup" aria-label={t('Score')}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={ratings[q.id]?.score === n} onClick={() => setRatings({ ...ratings, [q.id]: { note: ratings[q.id]?.note || '', score: n } })} className={`h-9 w-9 rounded-md text-sm tabular-nums ${ratings[q.id]?.score === n ? 'bg-primary text-primary-foreground' : 'bg-card shadow-field hover:bg-accent'}`}>{n}</button>)}</div>
        <textarea className={`${area} min-h-16`} dir="auto" placeholder={t('What did the person say?')} aria-label={t('What did the person say?')} value={ratings[q.id]?.note || ''} onChange={(e) => setRatings({ ...ratings, [q.id]: { score: ratings[q.id]?.score || 0, note: e.target.value } })} /></li>)}</ol>
      <div className="mt-4 flex gap-2"><Button size="sm" disabled={busy} onClick={() => send(true)}>{t('Hand in my scores')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => send(false)}>{t('Save for later')}</Button></div>
    </Panel>
  );
}

export default function EvaluationPage() {
  const { t, skill, label, date, num } = useT(); const router = useRouter(); const id = router.query.id as string | undefined; const person = router.query.person as string | undefined;
  const url = `/api/v1/jobs/${id}/evaluation`; const { data, error, reload } = useApi(id && router.isReady ? `${url}${person ? `?person=${person}` : ''}` : null);
  const { run, busy } = useSend(reload); const [test, setTest] = useState(''); const [extra, setExtra] = useState('0'); const [value, setValue] = useState('advance'); const [reason, setReason] = useState('');
  const applied = data?.applicants || [];
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={data?.person?.full_name || data?.job.title || t('Interviews and decisions')} description={data?.person ? data.job.title : undefined} back={person ? { href: `/recruiter/jobs/${id}/evaluation`, label: t('Everyone for this job') } : { href: '/recruiter/jobs', label: t('Jobs') }} nav={id && <JobTabs id={id} current="evaluation" />}>
        {!data ? <Loading error={error} /> : !data.person ? <>
          <Panel title={t('People to evaluate')}>{applied.length === 0 ? <p className="text-sm text-muted-foreground">{t('Nobody has applied yet.')}</p> : <Rows className="divide-y">{applied.map((p: any) => <li key={p.candidate_id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span className="flex items-center gap-3"><bdi className="font-medium">{p.profiles?.full_name}</bdi><Badge variant="secondary">{label(`stage_${p.status}`)}</Badge></span><Button asChild size="sm" variant="outline"><Link href={`/recruiter/jobs/${id}/evaluation?person=${p.candidate_id}`}>{t('Evaluate')}</Link></Button></li>)}</Rows>}</Panel>
          <Kit key={data.kit?.id || 'new'} data={data} url={url} onSaved={reload} /></> : <>
          <Panel title={t('Fit')} actions={<Badge variant="info">{label(`stage_${data.person.stage}`)}</Badge>}>{data.fit ? <div className="space-y-3"><div className="max-w-60"><FitRange low={data.fit.low} high={data.fit.high} /></div><SkillLines lines={data.fit.lines} names={data.names} /><RuleList rules={data.fit.rules} /></div> : <p className="text-sm text-muted-foreground">{t('Add the skills this job needs first.')}</p>}</Panel>
          <Panel title={t('Tests')} text={t('A test at work level says more than a CV. Give extra time to anyone who asks for it because of a disability or illness.')}>
            {data.attempts.length > 0 && <Rows className="mb-4 divide-y">{data.attempts.map((a: any) => <li key={a.id} className="flex flex-wrap items-center gap-3 py-2 text-sm"><span className="font-medium" dir="auto">{a.assessments.title}</span><span className="text-[13px] text-muted-foreground">{skill(data.names, a.assessments.skill_id)}</span><Badge variant={a.status === 'scored' ? 'success' : 'secondary'}>{label(`attempt_${a.status}`)}{a.level !== null ? ` · ${t('Level {n}', { n: num(a.level) })}` : ''}</Badge>{a.watched && <span className="text-[13px] text-muted-foreground">{t('Taken under supervision')}</span>}{a.can_confirm && <Button size="sm" variant="outline" disabled={busy} onClick={() => run('PATCH', '/api/v1/assessments/attempt', { id: a.id, watched: true }, t('Saved'))}>{t('I was there during this test')}</Button>}</li>)}</Rows>}
            {data.tests.length === 0 ? <p className="text-sm text-muted-foreground"><Link className="underline underline-offset-4" href="/recruiter/assessments">{t('Make a test first')}</Link></p> : <div className="flex flex-wrap items-end gap-2"><Choice label={t('Test')} value={test} onChange={setTest} options={[['', t('Choose a test')], ...data.tests.map((x: any) => [x.id, `${x.title} · ${skill(data.names, x.skill_id)}`] as [string, string])]} /><Choice label={t('Extra time')} value={extra} onChange={setExtra} options={['0', '25', '50', '100'].map((n) => [n, n === '0' ? t('No extra time') : t('{n}% extra time', { n })])} /><Button size="sm" disabled={!test || busy} onClick={() => run('POST', url, { action: 'invite', person, assessment_id: test, extra_time: Number(extra) }, t('Invitation sent'))}>{t('Invite')}</Button></div>}</Panel>
          <Interview data={data} url={url} onSaved={reload} />
          <Panel title={t('Decision')} text={t('A person decides, never the score. The applicant sees the decision and can ask for a second look.')}>
            {data.blockers.length > 0 && <p className="mb-3 rounded-md bg-amber-50 p-3 text-[13px] text-amber-700">{t('Prove these must-have skills before an offer: {list}', { list: data.blockers.map((s: string) => skill(data.names, s)).join(', ') })}</p>}
            <div className="max-w-xl space-y-3"><Choice label={t('Decision')} value={value} onChange={setValue} options={['advance', 'hold', 'offer', 'hired', 'rejected'].map((v) => [v, label(`decision_${v}`)])} /><textarea className={area} dir="auto" aria-label={t('Reason')} placeholder={t('Reason, based on the skills and answers above')} value={reason} onChange={(e) => setReason(e.target.value)} /><Button size="sm" disabled={busy || reason.trim().length < 10 || (data.blockers.length > 0 && ['offer', 'hired'].includes(value))} onClick={async () => { if (await run('POST', url, { action: 'decision', person, value, reason }, t('Decision saved'))) setReason(''); }}>{t('Save the decision')}</Button></div>
            {data.decisions.length > 0 && <Rows className="mt-4 divide-y border-t">{data.decisions.map((d: any, i: number) => <li key={i} className="py-2.5 text-[13px]"><span className="font-medium">{label(`decision_${d.value}`)}</span> · {date(d.created_at)} · <span dir="auto">{d.profiles?.full_name}</span><span dir="auto" className="block text-muted-foreground">{d.reason}</span></li>)}</Rows>}</Panel></>}
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
}
