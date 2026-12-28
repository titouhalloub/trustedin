import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useUser } from '@supabase/auth-helpers-react';
import { useT } from '@/components/platform/kit';
import { cn } from '@/lib/utils';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

const RecruiterDashboardLayout = ({ children }: { children: ReactNode }) => {
  const router = useRouter(); const { t, lang, dir } = useT();
  const user = useUser();
  const { isActive, loading } = useSubscriptionStatus(user?.id);
  const [organizationAccessLoading, setOrganizationAccessLoading] = useState(true);
  const [hasEnterpriseAccess, setHasEnterpriseAccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const checkOrganizationAccess = async () => {
      if (!user) { setOrganizationAccessLoading(false); return; }
      try {
        const response = await fetch('/api/org/mine');
        const organizations: { customer_status?: string; role: string }[] = response.ok ? await response.json() : [];
        if (!cancelled) setHasEnterpriseAccess(organizations.some((org) => org.customer_status === 'active' && ['owner', 'recruiter'].includes(org.role)));
      } catch {
        if (!cancelled) setHasEnterpriseAccess(false);
      } finally {
        if (!cancelled) setOrganizationAccessLoading(false);
      }
    };
    setOrganizationAccessLoading(true);
    checkOrganizationAccess();
    return () => { cancelled = true; };
  }, [user?.id]);

  const navigation = [
    { name: 'Dashboard', href: '/recruiter/dashboard' },
    { name: 'Projects', href: '/recruiter/projects' },
    { name: 'Search', href: '/recruiter/search' },
    { name: 'Scoring', href: '/recruiter/scoring' },
    { name: 'Jobs', href: '/recruiter/jobs' },
    { name: 'Tests', href: '/recruiter/assessments' },
    { name: 'Board', href: '/org/board' },
    { name: 'Import', href: '/org/import' },
    { name: 'Credentials', href: '/org/credentials' },
    { name: 'Fairness', href: '/recruiter/fairness' },
    { name: 'Analytics', href: '/recruiter/analytics' },
  ];

  if (loading || organizationAccessLoading) {
    return <p role="status" className="page text-sm text-muted-foreground">{t('Loading')}…</p>;
  }

  if (!isActive && !hasEnterpriseAccess) {
    router.replace('/subscriptions');
    return null;
  }

  return (
    <div>
      <nav aria-label={t('Recruiting')} lang={lang} dir={dir} className="sticky top-14 z-20 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b bg-background px-4 sm:px-6">
        <ul className="flex gap-1">
          {navigation.map((item) => {
            const active = router.pathname === item.href || (item.href === '/recruiter/jobs' && router.pathname.startsWith('/recruiter/jobs/'));
            return (
              <li key={item.name}>
                <Link href={item.href} aria-current={active ? 'page' : undefined}
                  className={cn('relative flex h-11 items-center whitespace-nowrap px-3 text-sm after:absolute after:inset-x-0 after:bottom-0 after:h-0.5',
                    active ? 'font-medium text-foreground after:bg-foreground' : 'text-muted-foreground hover:text-foreground')}>
                  {t(item.name)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <main className="page">{children}</main>
    </div>
  );
};

export default RecruiterDashboardLayout;
