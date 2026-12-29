import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import VerificationsManagementPage from '@/components/admin/verifications';
import { PageHeader } from '@/components/PageHeader';
import { useVisitorT } from '@/components/platform/visitor';

const AREAS = [
  { href: '/admin/reports', title: 'Reports and requests', text: 'Reports from members and requests to delete an account.' },
  { href: '/admin/users', title: 'Users', text: 'Members, their roles and their profiles.' },
  { href: '/admin/posts', title: 'Posts', text: 'Remove posts that break the rules.' },
  { href: '/admin/subscriptions', title: 'Subscriptions', text: 'Switch a plan on after a payment, or give a trial.' },
  { href: '/admin/partners', title: 'Partners', text: 'Organizations that may issue assessed-by credentials.' },
  { href: '/admin/scoring', title: 'Trust Score', text: 'How the score is calculated for each kind of profession.' },
  { href: '/admin/platform', title: 'Platform control', text: 'New skills, second looks, complaints and failed work.' },
  { href: '/admin/job-import', title: 'Import jobs', text: 'Add many jobs at once from a CSV file.' },
];

export default function AdminDashboard() {
  const { t } = useVisitorT();
  return (
    <main className="page">
      <PageHeader title={t('Admin')} />
      <div className="space-y-6">
        <VerificationsManagementPage />
        <ul className="grid gap-px overflow-hidden rounded-md bg-border shadow-card sm:grid-cols-2">
          {AREAS.map((area) => (
            <li key={area.href} className="bg-card sm:last:odd:col-span-2">
              <Link href={area.href} className="flex h-full items-center gap-4 p-4 hover:bg-accent sm:px-5">
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{t(area.title)}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{t(area.text)}</span></span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
