import Link from 'next/link';
import { FitRange, RuleList, SkillLines, useApi, useT } from './kit';

/** The member's own fit, inside a job. Shows nothing when the job has no list of skills. */
export function JobFit({ jobId }: { jobId: number }) {
  const { t, lang, dir, num } = useT(); const { data } = useApi(`/api/v1/jobs/${jobId}/fit`);
  if (!data?.fit) return null;
  const { fit, names } = data;
  return (
    <section lang={lang} dir={dir} className={`space-y-3 rounded-md border p-4 ${lang === 'ar' ? 'font-arabic' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-sm"><h3 className="text-base font-semibold">{t('Your fit')}</h3><p className="text-[13px] text-muted-foreground">{t('The range gets smaller as more of your skills are proven. A person always makes the decision.')}</p></div>
        <FitRange low={fit.low} high={fit.high} />
      </div>
      {fit.candidate !== null && <p className="text-[13px]">{t('This job gives you {n}% of what you asked for.', { n: num(fit.candidate, 0) })}</p>}
      <RuleList rules={fit.rules} />
      <SkillLines lines={fit.lines} names={names} />
      <div className="flex flex-wrap gap-4 text-[13px]"><Link className="underline underline-offset-4" href="/skills">{t('Prove a skill')}</Link>{data.organization_id && <Link className="underline underline-offset-4" href={`/employers/${data.organization_id}`}>{t('About this employer')}</Link>}</div>
    </section>
  );
}
