import { Rows } from '@/components/motion';
import { Check, CheckIn, Page, Panel, Quiet, useAction, useData, useTexts, Waiting } from '@/components/moat/kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function AfterHire() {
  const { t, date, label } = useTexts(); const url = '/api/v1/me/follow-ups'; const { data, error, reload } = useData(url); const { run, busy } = useAction(reload); const act = (body: object) => run('POST', url, body); const today = new Date().toISOString().slice(0, 10);
  return (
    <Page title={t('After hiring')} description={t('Three short check-ins help everyone see which proofs and jobs are good. You decide if they happen.')} back={{ href: '/my-proof', label: t('My proof') }}>
      {!data ? <Waiting error={error} /> : <>
        {!data.placements.length && <Panel title={t('No new job yet')} text={t('When an employer on Trustedin hires you, it appears here.')} />}
        {data.placements.map((row: any) => (
          <Panel key={row.id} title={`${row.jobs?.title ?? ''} · ${row.organizations?.name ?? ''}`}>
            <div className="flex flex-wrap items-center gap-3 text-sm">{!row.started_on ? <Quiet>{t('The employer has not given a start date yet.')}</Quiet> : <><span>{t('Start date: {date}', { date: date(row.started_on) })}</span>
              {row.person_confirmed_at ? <Badge variant="success">{t('You confirmed this hire.')}</Badge> : row.status !== 'cancelled' && row.started_on <= today && <Button size="sm" disabled={busy} onClick={() => act({ action: 'confirm_start', placement: row.id, started_on: row.started_on })}>{t('Yes, I started on this day')}</Button>}</>}</div>
            <Check checked={!!row.agreed} disabled={busy} onChange={(granted) => act({ action: 'consent', placement: row.id, granted })}><span className="font-medium">{t('I agree to the check-ins after 30, 90 and 180 days')}</span><span className="mt-0.5 block text-muted-foreground">{t('The employer is asked about your work too. You see its answers; it never sees yours. The answers are not part of any score and may not be used to dismiss anyone. If you change your mind, all answers are deleted.')}</span></Check>
            {row.agreed && !!row.follow_ups.length && <div className="grid gap-5 sm:grid-cols-2">{(['employee', 'employer'] as const).map((side) => <div key={side} className="space-y-2"><h3 className="text-[13px] font-semibold">{side === 'employee' ? t('Your answer') : t('The employer’s answer')}</h3>
              {row.follow_ups.filter((question: any) => question.side === side).map((question: any) => <CheckIn key={question.id} row={question} own={side === 'employee'} busy={busy} question={t('Do you still work there?')} rating={t('The job is as it was described')} onSend={(answer) => act({ action: 'answer', ...answer })} />)}</div>)}</div>}
          </Panel>))}
        {!!data.complaints.length && <Panel title={t('Reports you made')}><Rows className="divide-y">{data.complaints.map((row: any) => (
          <li key={row.id} className="space-y-1 py-2.5 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><span><span className="font-medium">{label(row.kind)}</span> <span className="text-muted-foreground">{row.organizations?.name} · {date(row.created_at)}</span></span>
            {row.solved_at ? <Badge variant="success">{t('Solved')}</Badge> : row.status === 'upheld' && <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: 'solved', id: row.id })}>{t('This is solved')}</Button>}</div>{row.employer_answer && <p className="text-[13px]"><span className="text-muted-foreground">{t('The employer says:')}</span> {row.employer_answer}</p>}</li>))}</Rows></Panel>}
        <Panel title={t('Group results')}><Check checked={data.results_agreed} disabled={busy} onChange={(granted) => act({ action: 'results', granted })}><span className="font-medium">{t('Count me in group results')}</span><span className="mt-0.5 block text-muted-foreground">{t('Training centres see rounded totals for groups of ten or more people. Nobody sees you in them.')}</span></Check></Panel>
      </>}
    </Page>
  );
}
