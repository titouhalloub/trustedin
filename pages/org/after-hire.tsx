import { Rows } from '@/components/motion';
import Link from 'next/link';
import { useState } from 'react';
import { CheckIn, Field, NoOrg, Page, Panel, Quiet, useAction, useData, useOrg, useTexts, Waiting } from '@/components/moat/kit';
import OrgNav from '@/components/org/OrgNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const URL = '/api/v1/org/after-hire';
export default function OrgAfterHire() {
  const { t, num, label } = useTexts(); const { org, none, error: orgError } = useOrg(); const { data, error, reload } = useData(org && `${URL}?org=${org.id}`); const { run, busy } = useAction(reload);
  const act = (body: object) => run('POST', URL, { organization_id: org!.id, ...body });
  return (
    <Page title={t('After hiring')} description={t('See whether your hiring choices and proofs worked out.')} nav={<OrgNav />} actions={org && <Button variant="outline" size="sm" asChild><Link href={`/employers/${org.id}/facts`}>{t('Public facts page')}</Link></Button>}>
      {none ? <NoOrg /> : !data ? <Waiting error={orgError || error} /> : <>
        <Panel title={t('Proofs you accepted without a new test')}>{data.reuse.share === null ? <Quiet>{t('No choices recorded yet. Open a job, then “Proofs from elsewhere”.')}</Quiet> : <p><span className="text-2xl font-semibold tabular-nums">{num(data.reuse.share)}%</span> <span className="text-sm text-muted-foreground">{t('{a} of {b} proofs', { a: num(data.reuse.accepted), b: num(data.reuse.choices) })}</span></p>}</Panel>
        <Panel title={t('New colleagues')} text={t('These answers help to judge tests and proofs. They are not part of any score and may not be used to dismiss anyone.')}>
          {!data.placements.length ? <Quiet>{t('Nobody has been hired through Trustedin yet.')}</Quiet> : <Rows className="divide-y">{data.placements.map((row: any) => <Colleague key={`${row.id}${row.started_on}`} row={row} busy={busy} act={act} />)}</Rows>}
        </Panel>
        {!!data.complaints.length && <Panel title={t('Reports about you')} text={t('Trustedin checked these and found them right. Only the person who reported can mark one as solved.')}><Rows className="divide-y">{data.complaints.map((row: any) => (
          <li key={row.id} className="space-y-2 py-3 text-sm"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{label(row.kind)}</span><span className="text-muted-foreground"><bdi dir="ltr">{row.created_at}</bdi></span>{row.solved_at && <Badge variant="success">{t('Solved')}</Badge>}</div>{row.solved_at ? row.employer_answer && <p>{row.employer_answer}</p> : <Answer row={row} busy={busy} act={act} />}</li>))}</Rows></Panel>}
      </>}
    </Page>
  );
}
type Act = (body: object) => Promise<any>;
function Colleague({ row, busy, act }: { row: any; busy: boolean; act: Act }) {
  const { t } = useTexts(); const [start, setStart] = useState(row.started_on || '');
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium">{row.name}</p><p className="text-[13px] text-muted-foreground">{row.jobs?.title}</p></div>
        {row.status === 'active' ? <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); act({ action: 'start', placement: row.id, started_on: start }); }}><Field label={t('Start date')}><input type="date" required className="field" value={start} onChange={(e) => setStart(e.target.value)} /></Field><Button size="sm" variant="outline" type="submit" disabled={busy || !start || start === row.started_on}>{t('Save')}</Button></form> : <Badge variant="secondary">{t('No longer there')}</Badge>}</div>
      {row.started_on && <Badge variant={row.person_confirmed_at ? 'success' : 'secondary'}>{row.person_confirmed_at ? t('Confirmed by the employee') : t('Not confirmed by the employee yet')}</Badge>}
      {!row.agreed ? <Quiet>{t('This person has not agreed to check-ins, so you will not be asked.')}</Quiet> : row.follow_ups.map((question: any) => <CheckIn key={question.id} row={question} own busy={busy} question={t('Does this person still work with you?')} rating={t('The skills are as the proofs said')} hint={t('The person can read your answer.')} onSend={(answer) => act({ action: 'answer', ...answer })} />)}
    </li>
  );
}
function Answer({ row, busy, act }: { row: any; busy: boolean; act: Act }) {
  const { t } = useTexts(); const [text, setText] = useState(row.employer_answer || '');
  return <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); act({ action: 'complaint', id: row.id, answer: text }); }}><Field label={t('What did you do about it?')}><textarea className="min-h-16 w-full rounded-md bg-card px-2.5 py-2 text-sm shadow-field" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></Field><Button size="sm" variant="outline" type="submit" disabled={busy || text.trim().length < 10 || text === row.employer_answer}>{t('Send answer')}</Button></form>;
}
