import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Button } from '@/components/ui/button';
import { AppealForm } from '@/components/platform/AppealForm';
import { area, Loading, Panel, PlatformPage, useApi, useSend, useT } from '@/components/platform/kit';
import { dirOf } from '@/lib/platform/languages';

export default function AssessmentPage() {
  const { t, num } = useT(); const id = useRouter().query.id as string | undefined;
  const { data, error, reload } = useApi(id ? `/api/v1/assessments/attempt?id=${id}` : null); const { run, busy } = useSend(reload);
  const [answers, setAnswers] = useState<Record<string, number>>({}); const [work, setWork] = useState(''); const [left, setLeft] = useState<number | null>(null);
  const due = data?.status === 'started' ? data.due_at : null;
  useEffect(() => { if (!due) { setLeft(null); return; } const tick = () => setLeft(Math.max(0, Math.round((Date.parse(due) - Date.now()) / 1000))); tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer); }, [due]);
  const submit = () => run('POST', '/api/v1/assessments/attempt', { id, action: 'submit', answers, work });
  if (!data) return <PlatformPage title={t('Test')}><Loading error={error} /></PlatformPage>;
  const choice = data.kind === 'knowledge' || data.kind === 'language';
  return (
    <PlatformPage title={data.title} back={{ href: '/skills', label: t('Your skills') }}>
      {data.status === 'invited' && <Panel title={t('Before you start')} text={choice ? t('The questions go from easy to hard. Your level is the highest one where most of your answers are right.') : t('You will describe or link your work. A person judges it against the points below.')}>
        <ul className="list-disc space-y-1 ps-5 text-sm">{choice && <li>{t('{n} questions', { n: data.count })}</li>}<li>{data.minutes ? t('{n} minutes once you start', { n: data.minutes }) : t('No time limit')}</li>{data.rubric.map((r: any) => <li key={r.id} dir="auto">{r.name}</li>)}</ul>
        <p className="mt-3 text-[13px] text-muted-foreground">{t('Need more time because of a disability or illness? Ask the recruiter before you start.')}</p>
        <Button className="mt-4" disabled={busy} onClick={() => run('POST', '/api/v1/assessments/attempt', { id, action: 'start' })}>{t('Start')}</Button></Panel>}
      {data.status === 'started' && <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {left !== null && <p role="timer" className="sticky top-16 z-10 w-fit rounded-md bg-card px-3 py-1.5 text-sm font-medium tabular-nums shadow-card">{t('Time left')}: <span dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span></p>}
        {data.instructions && <Panel title={t('Task')}><p dir="auto" className="whitespace-pre-wrap text-sm leading-6">{data.instructions}</p></Panel>}
        {choice ? data.questions.map((q: any, i: number) => <fieldset key={q.id} className="rounded-md bg-card p-4 shadow-card sm:p-5" lang={data.lang} dir={dirOf(data.lang)}><legend className="float-start mb-3 w-full text-sm font-medium">{num(i + 1)}. {q.question}</legend><div className="clear-both space-y-2">{q.options.map((option: string, n: number) => <label key={n} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent"><input type="radio" name={q.id} checked={answers[q.id] === n} onChange={() => setAnswers({ ...answers, [q.id]: n })} />{option}</label>)}</div></fieldset>)
          : <Panel title={t('Your answer')} text={t('Write it here, or add a link to your work and say what you did yourself.')}><textarea className={`${area} min-h-60`} dir="auto" required minLength={20} maxLength={20000} aria-label={t('Your answer')} value={work} onChange={(e) => setWork(e.target.value)} /></Panel>}
        <div className="flex flex-wrap items-center gap-3"><Button disabled={busy}>{t('Hand in')}</Button>{choice && <span className="text-[13px] text-muted-foreground">{t('{n} of {total} answered', { n: Object.keys(answers).length, total: data.questions.length })}</span>}</div></form>}
      {data.status === 'submitted' && <Panel title={t('Handed in')} text={t('Thank you. A person will look at your work. You will get a notification.')} />}
      {data.status === 'expired' && <Panel title={t('The time is over')} text={t('Ask the recruiter for a new invitation if something went wrong.')} />}
      {data.status === 'scored' && <Panel title={t('Your result: level {n}', { n: num(data.level) })} text={data.result?.late ? t('It was handed in after the time was over, so it does not count.') : t('It is now part of your skill passport.')}>
        <ul className="space-y-1 text-sm">{data.result?.byLevel?.map((row: any) => <li key={row.level}>{t('Level {n}', { n: row.level })}: {t('{n} of {total} right', { n: row.right, total: row.of })}</li>)}{data.result?.points?.map((point: any) => <li key={point.id}><span dir="auto">{point.name}</span>: {num(point.score)} / 5</li>)}</ul>{data.result?.feedback && <p dir="auto" className="mt-3 text-sm">{data.result.feedback}</p>}
        <div className="mt-4"><AppealForm subject="assessment" refId={data.id} /></div></Panel>}
    </PlatformPage>
  );
}
