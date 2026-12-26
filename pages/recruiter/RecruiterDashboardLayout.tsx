import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useUser } from '@supabase/auth-helpers-react';
import { Home, Search, Briefcase, BarChart2, FolderKanban, Share2, Contact, SlidersHorizontal, Users, Upload, BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

const RecruiterDashboardLayout = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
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
    { name: 'Dashboard', href: '/recruiter/dashboard', icon: Home },
    { name: 'Projects', href: '/recruiter/projects', icon: FolderKanban },
    { name: 'Candidate Search', href: '/recruiter/search', icon: Search },
    { name: 'Scoring Models', href: '/recruiter/scoring', icon: SlidersHorizontal },
    { name: 'Job Postings', href: '/recruiter/jobs', icon: Briefcase },
    { name: 'Hiring Board', href: '/org/board', icon: Users },
    { name: 'Import Candidates', href: '/org/import', icon: Upload },
    { name: 'Partner Credentials', href: '/org/credentials', icon: BadgeCheck },
    { name: 'Analytics', href: '/recruiter/analytics', icon: BarChart2 },
    { name: 'ATS Integration', href: '#', icon: Share2, comingSoon: true },
    { name: 'CRM Integration', href: '#', icon: Contact, comingSoon: true },
  ];

  if (loading || organizationAccessLoading) {
    return <div className="flex h-screen w-full items-center justify-center">Loading...</div>;
  }

  if (!isActive && !hasEnterpriseAccess) {
    router.replace('/subscriptions');
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/40 sm:flex-row">
      <nav
        aria-label="Recruiter sections"
        className="sticky top-0 z-30 flex gap-1 overflow-x-auto border-b bg-background px-2 py-2 sm:hidden"
      >
        {navigation
          .filter((item) => !item.comingSoon)
          .map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-sm text-muted-foreground transition-all',
                router.pathname === item.href && 'bg-muted font-medium text-primary'
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.name}
            </Link>
          ))}
      </nav>
      <aside className="hidden w-72 flex-col border-r bg-background sm:flex">
        <nav className="flex flex-col gap-2 p-4">
          {navigation.map((item) =>
            item.comingSoon ? (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-muted-foreground/50 cursor-not-allowed"
              >
                <div className="flex items-center gap-3">
                  <item.icon className="h-4 w-4" />
                  {item.name}
                </div>
                <Badge className="border-transparent bg-gradient-to-r from-orange-400 to-rose-500 text-primary-foreground shadow">
                  Soon
                </Badge>
              </div>
            ) : (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary',
                  router.pathname === item.href && 'bg-muted text-primary'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.name}
              </Link>
            )
          )}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
};

export default RecruiterDashboardLayout;