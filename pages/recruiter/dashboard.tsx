import Link from 'next/link';
import { FolderKanban, Search, SlidersHorizontal } from 'lucide-react';
import { PlatformPage, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';

const shortcuts = [
  {
    href: '/recruiter/scoring',
    icon: SlidersHorizontal,
    title: 'Scoring models',
    text: 'Create a scoring model for each role: describe the job, review the draft, activate it.',
  },
  {
    href: '/recruiter/search',
    icon: Search,
    title: 'Candidate search',
    text: 'Find candidates and sort them by the role fit of your active model.',
  },
  {
    href: '/recruiter/projects',
    icon: FolderKanban,
    title: 'Projects',
    text: 'Each project is a role. Its scoring model lives under Scoring models.',
  },
];

const DashboardPage = () => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Recruiting')} description={t('Your roles, the people you consider for them and how each role is scored.')}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shortcuts.map((s) => (
          <Link key={s.href} href={s.href} className="rounded-md bg-card p-5 shadow-card hover:bg-accent">
            <s.icon aria-hidden className="h-4 w-4 text-muted-foreground" />
            <span className="mt-3 block text-sm font-medium">{t(s.title)}</span>
            <span className="mt-1 block text-[13px] text-muted-foreground">{t(s.text)}</span>
          </Link>
        ))}
      </div>
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export default DashboardPage;
