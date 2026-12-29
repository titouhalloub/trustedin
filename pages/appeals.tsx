import { Rows } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { AppealForm } from '@/components/platform/AppealForm';
import { Loading, Panel, PlatformPage, useApi, useT } from '@/components/platform/kit';

export default function AppealsPage() {
  const { t, label, date } = useT(); const { data, error, reload } = useApi('/api/v1/me/appeals');
  return (
    <PlatformPage title={t('Decisions and second looks')} description={t('Every decision about you is made by a person. You can ask someone else to look again. You get an answer within 10 working days.')}>
      {!data ? <Loading error={error} /> : <>
        <Panel title={t('Decisions about you')}>{data.decisions.length === 0 ? <p className="text-sm text-muted-foreground">{t('No decisions yet.')}</p> : <Rows className="divide-y">{data.decisions.map((d: any, i: number) => <li key={i} className="space-y-2 py-3 text-sm"><div className="flex flex-wrap items-center gap-3"><span className="font-medium" dir="auto">{d.jobs?.title}</span><Badge variant="secondary">{label(`decision_${d.value}`)}</Badge><span className="text-[13px] text-muted-foreground">{date(d.created_at)}</span></div><AppealForm subject="decision" refId={d.job_id} onSent={reload} /></li>)}</Rows>}</Panel>
        <Panel title={t('Your requests')}>{data.appeals.length === 0 ? <p className="text-sm text-muted-foreground">{t('You have not asked for a second look.')}</p> : <Rows className="divide-y">{data.appeals.map((a: any) => <li key={a.id} className="space-y-1 py-3 text-sm"><div className="flex flex-wrap items-center gap-3"><span className="font-medium">{label(`subject_${a.subject}`)}</span><Badge variant={a.status === 'upheld' ? 'success' : 'secondary'}>{label(`appeal_${a.status}`)}</Badge><span className="text-[13px] text-muted-foreground">{a.status === 'open' ? t('Answer by {date}', { date: date(a.due_on) }) : date(a.decided_at)}</span></div><p dir="auto" className="text-muted-foreground">{a.message}</p>{a.answer && <p dir="auto">{a.answer}</p>}</li>)}</Rows>}</Panel></>}
    </PlatformPage>
  );
}
