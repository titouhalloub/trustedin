import { Rows } from '@/components/motion';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LevelBar, Loading, Panel, PlatformPage, useApi, useSend, useT } from '@/components/platform/kit';

export default function LearningPage() {
  const { t, skill, date, label } = useT(); const { data, error, reload } = useApi('/api/v1/me/learning'); const { run, busy } = useSend(reload);
  const set = (plan: any, status: string) => run('PATCH', '/api/v1/me/learning', { id: plan.id, status });
  return (
    <PlatformPage title={t('Your learning')} description={t('Plan, learn, then prove it. A level only rises when a test or a person confirms it.')}>
      {!data ? <Loading error={error} /> : <>
        {data.onboarding.map((plan: any) => <Panel key={plan.id} title={t('Your first 90 days at {name}', { name: plan.organizations?.name || '' })} text={t('Started on {date}', { date: date(plan.starts_on) })}>
          <ul className="space-y-2">{[...plan.tasks].sort((a: any, b: any) => a.day - b.day).map((task: any) => <li key={task.id}><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={task.done} disabled={busy} onChange={(e) => run('PATCH', '/api/v1/me/learning', { onboarding_id: plan.id, task_id: task.id, done: e.target.checked })} /><span><span className="me-2 text-xs text-muted-foreground">{t('Day {n}', { n: task.day })}</span>{t(task.title)}{task.skill_id && `: ${skill(data.names, task.skill_id)}`}</span></label></li>)}</ul></Panel>)}
        <Panel title={t('Learning plans')} actions={<Button asChild size="sm" variant="outline"><Link href="/for-you">{t('Find what to learn')}</Link></Button>}>
          {data.plans.length === 0 ? <p className="text-sm text-muted-foreground">{t('No plan yet. Start with a skill from your suggestions.')}</p> : <Rows className="divide-y">{data.plans.map((plan: any) => <li key={plan.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
            <span className="min-w-48 flex-1"><span className="font-medium">{skill(data.names, plan.skill_id)}</span><span className="block text-[13px] text-muted-foreground">{[plan.organizations?.name, plan.learning_items?.title, plan.due_on && t('by {date}', { date: date(plan.due_on) })].filter(Boolean).join(' · ')}</span>{/^https:\/\//.test(plan.learning_items?.url || '') && <a className="text-[13px] underline underline-offset-4" href={plan.learning_items.url} target="_blank" rel="noopener noreferrer">{t('Open the course')}</a>}</span>
            <LevelBar level={plan.level_after ?? plan.level_before} needed={plan.target_level} /><Badge variant={plan.status === 'proven' ? 'success' : plan.status === 'completed' ? 'warning' : 'secondary'}>{label(`plan_${plan.status}`)}</Badge>
            <span className="flex gap-2">{plan.status === 'planned' && <Button size="sm" variant="outline" disabled={busy} onClick={() => set(plan, 'started')}>{t('Start')}</Button>}{plan.status === 'started' && <Button size="sm" variant="outline" disabled={busy} onClick={() => set(plan, 'completed')}>{t('I finished')}</Button>}{plan.status !== 'proven' && !plan.organization_id && <Button size="sm" variant="ghost" disabled={busy} onClick={() => set(plan, 'cancelled')}>{t('Remove')}</Button>}</span>
            {plan.status === 'completed' && <p className="w-full text-[13px] text-muted-foreground">{t('Now prove it: take a test, or ask your manager or a partner to check it.')}</p>}</li>)}</Rows>}
        </Panel></>}
    </PlatformPage>
  );
}
