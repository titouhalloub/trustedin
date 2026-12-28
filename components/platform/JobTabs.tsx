import Link from 'next/link';
import { useT } from './kit';

/** The four steps of one job, in the order they are done. */
export function JobTabs({ id, current }: { id: string; current: 'requirements' | 'matches' | 'evaluation' }) {
  const { t } = useT();
  const tabs = [['requirements', t('Skills needed')], ['matches', t('Matches')], ['evaluation', t('Interviews and decisions')], ['applicants', t('Applicants')]];
  return (
    <nav aria-label={t('This job')} className="mb-6 flex gap-5 overflow-x-auto overflow-y-hidden border-b text-sm [scrollbar-width:none]">
      {tabs.map(([key, name]) => <Link key={key} href={`/recruiter/jobs/${id}/${key}`} aria-current={key === current ? 'page' : undefined} className={`-mb-px whitespace-nowrap border-b-2 py-2.5 ${key === current ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{name}</Link>)}
    </nav>
  );
}
