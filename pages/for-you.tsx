import { Rows } from '@/components/motion';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FitRange, Loading, Panel, PlatformPage, useApi, useSend, useT } from '@/components/platform/kit';

export default function ForYouPage() {
  const { t, skill, role, num, label } = useT(); const { data, error, reload } = useApi('/api/v1/me/recommendations'); const { run, busy } = useSend(reload);
  const of = (kind: string) => (data?.items || []).filter((item: any) => item.kind === kind);
  const list = (ids: string[]) => ids.map((id) => skill(data.names, id)).join(', ');
  const no = (item: any) => <Button size="sm" variant="ghost" disabled={busy} onClick={() => run('PATCH', '/api/v1/me/recommendations', { id: item.id, status: 'dismissed' })}>{t('Not for me')}</Button>;
  return (
    <PlatformPage title={t('For you')} description={t('Suggestions from your proven skills and what you asked for. Nobody can pay for a better place.')} actions={<Button asChild size="sm" variant="outline"><Link href="/settings/preferences">{t('What I want')}</Link></Button>}>
      {!data ? <Loading error={error} /> : <>
        <Panel title={t('Jobs')} text={t('Best match for both sides first, with no more than three from one employer at the top.')}>
          {of('job').length === 0 ? <p className="text-sm text-muted-foreground">{t('No job fits well enough yet. Add skills, or tell us what you want.')}</p> :
            <Rows className="divide-y">{of('job').map((item: any) => <li key={item.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center">
              <div className="min-w-0 text-sm"><p className="font-medium" dir="auto">{item.title}{item.reasons.internal && <Badge variant="info" className="ms-2">{t('Inside your company')}</Badge>}</p><p className="text-[13px] text-muted-foreground">{[item.reasons.employer, item.reasons.location].filter(Boolean).join(' · ')}</p>
                {item.reasons.met.length > 0 && <p className="mt-1 text-[13px]">{t('You have: {list}', { list: list(item.reasons.met) })}</p>}{item.reasons.gaps.length > 0 && <p className="text-[13px] text-muted-foreground">{t('Still to prove: {list}', { list: list(item.reasons.gaps) })}</p>}</div>
              <FitRange low={item.reasons.low} high={item.reasons.high} />
              <div className="flex gap-2"><Button asChild size="sm" variant="outline"><Link href={`/jobs?job=${item.ref}`}>{t('Open')}</Link></Button>{no(item)}</div></li>)}</Rows>}
        </Panel>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t('Next skill to learn')} text={t('The skill that opens the most jobs for the least effort.')}>{of('skill').length === 0 ? <p className="text-sm text-muted-foreground">{t('Nothing to suggest right now.')}</p> : <Rows className="divide-y">{of('skill').map((item: any) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium">{skill(data.names, item.ref)}</span><span className="block text-[13px] text-muted-foreground">{t('More jobs at level {level}: {n}', { level: num(item.reasons.target), n: item.reasons.jobs })}</span></span><span className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => run('POST', '/api/v1/me/learning', { skill: item.ref, target: item.reasons.target }, t('Added to your learning'))}>{t('Plan it')}</Button>{no(item)}</span></li>)}</Rows>}</Panel>
          <Panel title={t('Career moves')} text={t('Roles close to what you can already do.')}>{of('career').length === 0 ? <p className="text-sm text-muted-foreground">{t('Add skills to see roles that suit you.')}</p> : <Rows className="divide-y">{of('career').map((item: any) => <li key={item.id} className="grid gap-3 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-center"><span><span className="font-medium">{role({ name: item.title, name_fr: item.reasons.fr, name_ar: item.reasons.ar })}</span>{item.reasons.gaps.length > 0 && <span className="block text-[13px] text-muted-foreground">{t('Still to prove: {list}', { list: list(item.reasons.gaps) })}</span>}</span><FitRange low={item.reasons.low} high={item.reasons.high} />{no(item)}</li>)}</Rows>}</Panel>
        </div>
        {of('training').length > 0 && <Panel title={t('Courses')} text={t('Cheapest and shortest first. Finishing a course does not raise your level. A test afterwards does.')}><Rows className="divide-y">{of('training').map((item: any) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><span><span className="font-medium" dir="auto">{item.title}</span>{item.reasons.sponsored && <Badge variant="warning" className="ms-2">{t('Sponsored')}</Badge>}<span className="block text-[13px] text-muted-foreground">{[skill(data.names, item.reasons.skill_id), label(item.reasons.method), t('{n} hours', { n: num(item.reasons.hours) }), Number(item.reasons.cost) ? `${num(item.reasons.cost, 0)} ${item.reasons.currency || ''}` : t('Free')].join(' · ')}</span></span><span className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => run('POST', '/api/v1/me/learning', { item_id: item.ref }, t('Added to your learning'))}>{t('Plan it')}</Button>{no(item)}</span></li>)}</Rows></Panel>}
      </>}
    </PlatformPage>
  );
}
