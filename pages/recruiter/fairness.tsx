import { Rows } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { AppealAnswer } from '@/components/platform/AppealAnswer';
import { Loading, NoOrg, Panel, PlatformPage, useApi, useOrg, useSend, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';

export default function FairnessPage() {
  const { t, label, num } = useT(); const { org, none, error: orgError } = useOrg(); const { data, error, reload } = useApi(org ? `/api/v1/org/fairness?org=${org.id}` : null); const { run, busy } = useSend(reload);
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Fairness')} description={t('Checks whether some groups move forward less often. Only totals from people who agreed are shown.')}>
        {none ? <NoOrg /> : !data ? <Loading error={error || orgError} /> : <>
          <Panel title={t('Requests for a second look')} text={t('Answer within 10 working days. The person who made the first decision cannot answer.')}>{data.appeals.length === 0 ? <p className="text-sm text-muted-foreground">{t('No requests.')}</p> : <Rows className="divide-y">{data.appeals.map((a: any) => <AppealAnswer key={a.id} appeal={a} busy={busy} onAnswer={(status, answer) => run('PATCH', '/api/v1/org/fairness', { organization_id: org!.id, id: a.id, status, answer }, t('Answer sent'))} />)}</Rows>}</Panel>
          {['gender', 'age', 'disability'].map((key) => <Panel key={key} title={label(`dimension_${key}`)}>{!data.groups[key].some((g: any) => g.state !== 'not_enough') ? <p className="text-sm text-muted-foreground">{t('Not enough people have answered yet to show this safely.')}</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-start text-muted-foreground">{[t('Group'), t('Applied'), t('Moved forward'), t('Against the highest group'), ''].map((h, i) => <th key={i} className="px-2 py-2 text-start font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{data.groups[key].map((g: any) => <tr key={g.group}><td className="px-2 py-2.5">{label(g.group)}</td><td className="px-2 py-2.5 tabular-nums">{g.state === 'not_enough' ? t('Too few to show') : num(g.applied)}</td><td className="px-2 py-2.5 tabular-nums">{g.rate === null ? '–' : `${num(g.rate * 100, 0)}%`}</td><td className="px-2 py-2.5 tabular-nums">{num(g.ratio, 2)}</td><td className="px-2 py-2.5">{g.state === 'review' && <Badge variant="warning">{t('Look into this')}</Badge>}</td></tr>)}</tbody></table></div>}</Panel>)}
          <p className="text-[13px] text-muted-foreground">{t('A value under 0.80 is a signal to look closer, not proof of unfair treatment.')} {t('Numbers are rounded and renewed once a month, so nobody can be picked out.')}</p></>}
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
}
