import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';
import { Briefcase, Building2, Gift, Home, LayoutGrid, Mail, Search, Settings, ShieldCheck, Users } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Logo from '@/components/Logo';
import { NotificationBell } from '@/components/NotificationBell';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/feed', label: 'Home', icon: Home, match: '/feed' },
  { href: '/network', label: 'Network', icon: Users, match: '/network' },
  { href: '/messages', label: 'Messages', icon: Mail, match: '/messages' },
  { href: '/jobs', label: 'Jobs', icon: Briefcase, match: '/jobs' },
  { href: '/org', label: 'Org', icon: Building2, match: '/org' },
  { href: '/profile/referrals', label: 'Referrals', icon: Gift, match: '/profile/referrals' },
  { href: '/papo/dashboard', label: 'Papo', icon: LayoutGrid, match: '/papo' },
];

// Public pages, plus the feed, which draws its own header and bottom bar.
const NO_NAV = ['/', '/auth', '/feed', '/subscriptions'];

const isActive = (pathname: string, match: string) => pathname === match || pathname.startsWith(`${match}/`);

/** One main menu for every signed-in page: top bar on wide screens, bottom bar on phones. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const user = useUser();
  const supabase = useSupabaseClient();
  const { pathname } = useRouter();
  const [profile, setProfile] = useState<{ full_name?: string | null; avatar_url?: string | null; role?: string | null } | null>(null);
  const show = !!user && !NO_NAV.includes(pathname);

  useEffect(() => {
    if (!show || !user) return;
    supabase
      .from('profiles')
      .select('full_name, avatar_url, role')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => setProfile(data));
  }, [show, user, supabase]);

  if (!show) return <>{children}</>;

  const initial = profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'U';

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b bg-background">
        <div className="container flex h-14 items-center gap-4">
          <Logo variant="full" href="/feed" />
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {LINKS.map(({ href, label, icon: Icon, match }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, match) ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted',
                  isActive(pathname, match) ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/search" aria-label="Search" className="rounded-md p-2 text-muted-foreground hover:bg-muted">
              <Search className="h-5 w-5" />
            </Link>
            <NotificationBell />
            {profile?.role === 'admin' && (
              <Link href="/admin" aria-label="Admin" title="Admin" className="rounded-md p-2 text-muted-foreground hover:bg-muted">
                <ShieldCheck className="h-5 w-5" />
              </Link>
            )}
            <Link href="/settings" aria-label="Settings" title="Settings" className="rounded-md p-2 text-muted-foreground hover:bg-muted">
              <Settings className="h-5 w-5" />
            </Link>
            <Link href="/profile" aria-label="Your profile">
              <Avatar className="h-8 w-8">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt={profile?.full_name || 'You'} />
                <AvatarFallback>{initial}</AvatarFallback>
              </Avatar>
            </Link>
          </div>
        </div>
      </header>

      <div className="pb-16 md:pb-0">{children}</div>

      <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background md:hidden">
        <div className="flex h-16 items-center justify-around">
          {LINKS.map(({ href, label, icon: Icon, match }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(pathname, match) ? 'page' : undefined}
              className={cn(
                'flex min-w-[44px] flex-col items-center gap-0.5 px-1 py-1',
                isActive(pathname, match) ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px]">{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}

export default AppShell;
