import { Rows } from '@/components/motion';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { UserAvatar } from '@/components/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { JobTabs } from '@/components/platform/JobTabs';
import { FitRange, Loading, Panel, PlatformPage, RuleList, SkillLines, useApi, useSend, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from '../../RecruiterDashboardLayout';

export default function MatchesPage() {
  const { t, skill, num, date, label } = useT(); const id = useRouter().query.id as string | undefined;
  const { data, error, reload } = useApi(id ? `/api/v1/jobs/${id}/matches` : null); const { run, busy } = useSend(reload); const [open, setOpen] = useState('');
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={data?.job.title || t('Matches')} back={{ href: '/recruiter/jobs', label: t('Jobs') }} nav={id && <JobTabs id={id} current="matches" />}
        actions={data?.has_requirements && <Button size="sm" disabled={busy} onClick={() => run('POST', `/api/v1/jobs/${id}/matches`, undefined, t('List updated'))}>{data.run ? t('Update the list') : t('Find matches')}</Button>}>
        {!data ? <Loading error={error} /> : !data.has_requirements ? <Panel title={t('Say what the job needs first')} text={t('Matching compares people with the skills you list.')}><Button asChild size="sm"><Link href={`/recruiter/jobs/${id}/requirements`}>{t('Add skills')}</Link></Button></Panel> :
          !data.run ? <Panel title={t('No list yet')} text={t('Only people who applied, or who agreed to be found, are compared.')} /> :
          <Panel title={t('People: {n}', { n: num(data.people.length) })} text={`${t('Updated on {date}.', { date: date(data.run.created_at) })} ${t('A wide range means little is proven yet, not that the person is weak. Trust Score, photo and name never change the order.')}`}>
            {data.stale && <p className="mb-3 rounded-md bg-amber-50 p-3 text-[13px] text-amber-700">{t('New applicants or new proof have arrived since. Update the list to count them.')}</p>}
            {data.people.length === 0 ? <p className="text-sm text-muted-foreground">{t('Nobody to compare yet.')}</p> : <Rows className="divide-y">{data.people.map((p: any) => <li key={p.person_id} className="py-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center">
                <div className="flex min-w-0 items-center gap-3"><UserAvatar name={p.profiles?.full_name} src={p.profiles?.avatar_url} className="h-9 w-9 shrink-0" /><div className="min-w-0 text-sm"><Link href={`/${p.profiles?.username || p.person_id}`} className="block truncate font-medium hover:underline"><bdi>{p.profiles?.full_name}</bdi></Link><span className="block truncate text-[13px] text-muted-foreground"><bdi>{p.profiles?.headline}</bdi></span></div>{p.stage ? <Badge variant="info">{label(`stage_${p.stage}`)}</Badge> : <Badge variant="secondary">{t('Agreed to be found')}</Badge>}</div>
                <FitRange low={Number(p.fit_low)} high={Number(p.fit_high)} />
                <div className="flex gap-2"><Button size="sm" variant="outline" aria-expanded={open === p.person_id} onClick={() => setOpen(open === p.person_id ? '' : p.person_id)}>{t('Why')}</Button>{p.stage && <Button asChild size="sm"><Link href={`/recruiter/jobs/${id}/evaluation?person=${p.person_id}`}>{t('Evaluate')}</Link></Button>}</div></div>
              {open === p.person_id && <div className="mt-3 space-y-3 rounded-md bg-muted/60 p-3"><SkillLines lines={p.reasons.lines} names={data.names} /><RuleList rules={p.reasons.rules || []} />
                {p.open_checks?.length > 0 && <p className="text-[13px]">{t('Check next: {list}', { list: p.open_checks.map((x: any) => (typeof x === 'string' ? (data.names[x] ? skill(data.names, x) : label(`rule_${x}`)) : skill(data.names, x.skill_id))).join(', ') })}</p>}
                {p.candidate_fit !== null && <p className="text-[13px] text-muted-foreground">{t('The job gives this person {n}% of what they asked for.', { n: num(p.candidate_fit, 0) })}</p>}</div>}
            </li>)}</Rows>}</Panel>}
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
}
