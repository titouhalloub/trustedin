import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import * as Drawer from '@radix-ui/react-dialog';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';
import {
  BadgeCheck, Briefcase, ChartLine, GraduationCap, Scale, Sparkles, Building2, CreditCard, Gift, Home, LayoutGrid, LogOut, Mail, Menu, Monitor, Moon, ScanSearch,
  Settings, ShieldCheck, Store, Sun, Target, User, Users, X, type LucideIcon,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Logo from '@/components/Logo';
import { ActiveMark, Enter } from '@/components/motion';
import { usePendingPath } from '@/components/motion/progress';
import { LanguageSelect, useT } from '@/components/platform/kit';
import { NotificationBell } from '@/components/NotificationBell';
import { PeopleQuickSearch } from '@/components/PeopleQuickSearch';
import { clearAccessCache, useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { NO_NAV_ROUTES } from '@/lib/routes';
import { useTheme, type Theme } from '@/lib/theme';
import { cn, getInitials } from '@/lib/utils';

type NavItem = { href: string; label: string; icon: LucideIcon; match?: string[] };
type NavGroup = { title?: string; items: NavItem[] };

const MAIN: NavItem[] = [
  { href: '/feed', label: 'Home', icon: Home },
  { href: '/network', label: 'Network', icon: Users },
  { href: '/messages', label: 'Messages', icon: Mail },
  { href: '/jobs', label: 'Jobs', icon: Briefcase },
];
const GROW: NavItem[] = [
  { href: '/for-you', label: 'For you', icon: Sparkles },
  { href: '/skills', label: 'Skills', icon: BadgeCheck, match: ['/skills', '/assessments'] },
  { href: '/learning', label: 'Learning', icon: GraduationCap },
  { href: '/appeals', label: 'Decisions', icon: Scale },
  { href: '/market', label: 'Job market', icon: ChartLine },
];
const YOU: NavItem[] = [
  { href: '/profile', label: 'Profile', icon: User, match: ['/profile', '/profile/edit'] },
  { href: '/trust-report', label: 'Trust report', icon: ShieldCheck },
  { href: '/my-proof', label: 'My proof', icon: BadgeCheck },
  { href: '/papo/dashboard', label: 'Papos', icon: LayoutGrid, match: ['/papo'] },
  { href: '/profile/referrals', label: 'Referrals', icon: Gift },
];
const PHONE: NavItem[] = [...MAIN, YOU[0]];
const RECRUITING: NavItem = { href: '/recruiter/dashboard', label: 'Recruiting', icon: Target, match: ['/recruiter', '/org/board', '/org/import', '/org/credentials'] };

/** The most specific match wins, so "/profile/referrals" does not also light up "Profile". */
function isActive(pathname: string, item: NavItem) {
  if (item.href === '/profile') return item.match!.includes(pathname);
  if (item.href === '/org' && RECRUITING.match!.includes(pathname)) return false;
  return (item.match || [item.href]).some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function NavLinks({ groups, pathname, name }: { groups: NavGroup[]; pathname: string; name?: string }) {
  const { t, lang, dir } = useT();
  return (
    <nav aria-label={t('Main menu')} lang={lang} dir={dir} className="group/marked relative isolate flex-1 space-y-4 overflow-y-auto px-2 py-2">
      <ActiveMark active="[aria-current=page]" name={name} className="rounded-md bg-gray-200" />
      {groups.map((group, index) => (
        <div key={group.title || index}>
          {group.title && <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{t(group.title)}</p>}
          <ul className="space-y-px">
            {group.items.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? 'page' : undefined}
                    className={cn('flex h-9 items-center gap-2.5 rounded-md px-3 text-sm font-medium tracking-[-0.28px] transition-colors',
                      active ? 'bg-gray-200 text-foreground group-data-[marked]/marked:bg-transparent' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}>
                    <item.icon aria-hidden className="h-4 w-4" />{t(item.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const THEMES: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }, { value: 'system', label: 'Same as device', icon: Monitor },
];

/** One frame for every signed-in page: side menu on wide screens, bottom bar and drawer on small ones. */
export function AppShell({ children, bare = false }: { children: React.ReactNode; bare?: boolean }) {
  const user = useUser();
  const supabase = useSupabaseClient();
  const router = useRouter();
  const pending = usePendingPath();
  // The menu follows a click at once, before the page is there.
  const pathname = pending ?? router.pathname;
  const { theme, setTheme } = useTheme();
  const [profile, setProfile] = useState<{ full_name?: string | null; avatar_url?: string | null; role?: string | null } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const show = !!user && !bare && !NO_NAV_ROUTES.includes(router.pathname);
  const { t, lang, dir } = useT(show);
  const userId = user?.id;
  const { isActive: canRecruit } = useSubscriptionStatus(show ? userId : undefined);

  useEffect(() => {
    if (!show || !userId) return;
    supabase.from('profiles').select('full_name, avatar_url, role').eq('id', userId).maybeSingle().then(({ data }) => setProfile(data));
  }, [show, userId, supabase]);

  useEffect(() => { setMenuOpen(false); }, [router.asPath]);

  if (!show) return <>{children}</>;

  const work: NavItem[] = [
    ...(canRecruit ? [RECRUITING] : []),
    { href: '/org', label: 'Organization', icon: Building2 },
    { href: '/marketplace', label: 'Talent market', icon: Store },
    { href: '/search', label: 'Look up a contact', icon: ScanSearch },
  ];
  const groups: NavGroup[] = [
    { items: MAIN }, { title: 'Grow', items: GROW }, { title: 'You', items: YOU }, { title: 'Work', items: work },
    { title: 'Account', items: [
      { href: '/settings', label: 'Settings', icon: Settings }, { href: '/subscriptions', label: 'Plans', icon: CreditCard },
      ...(profile?.role === 'admin' ? [{ href: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
    ] },
  ];
  const name = profile?.full_name || t('Your account');
  const signOut = async () => {
    await supabase.auth.signOut();
    clearAccessCache();
    router.push('/auth');
  };

  return (
    <>
      <a href="#content" className="sr-only z-[100] rounded-md bg-card px-3 py-2 text-sm shadow-menu focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{t('Skip to content')}</a>

      <aside lang={lang} dir={dir} className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e bg-background lg:flex">
        <div className="flex h-14 shrink-0 items-center px-5"><Logo href="/feed" /></div>
        <NavLinks groups={groups} pathname={pathname} name="side" />
      </aside>

      <div dir={dir} className="flex min-h-dvh min-w-0 flex-col lg:ps-64">
        <header lang={lang} className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 sm:px-6">
          <Drawer.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Drawer.Trigger asChild><Button variant="ghost" size="icon" aria-label={t('Open menu')} className="-ms-2 lg:hidden"><Menu className="h-5 w-5" /></Button></Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
              <Drawer.Content aria-describedby={undefined} lang={lang} dir={dir} className={cn('fixed inset-y-0 start-0 z-50 flex w-72 max-w-[85vw] flex-col bg-background shadow-modal outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-200', dir === 'rtl' ? 'data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right' : 'data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left')}>
                <div className="flex h-14 shrink-0 items-center justify-between ps-5 pe-2">
                  <Drawer.Title className="sr-only">{t('Main menu')}</Drawer.Title>
                  <Logo href="/feed" />
                  <Drawer.Close asChild><Button variant="ghost" size="icon" aria-label={t('Close menu')}><X className="h-5 w-5" /></Button></Drawer.Close>
                </div>
                <NavLinks groups={groups} pathname={pathname} />
              </Drawer.Content>
            </Drawer.Portal>
          </Drawer.Root>

          <PeopleQuickSearch userId={user.id} className="min-w-0 flex-1 sm:max-w-xs" />

          <div className="ms-auto flex shrink-0 items-center gap-1">
            <LanguageSelect className="hidden w-auto sm:block" />
            <NotificationBell />
            <DropdownMenu dir={dir}>
              <DropdownMenuTrigger aria-label={t('Your account')} className="rounded-full p-1">
                <Avatar className="h-8 w-8"><AvatarImage src={profile?.avatar_url ?? undefined} alt="" /><AvatarFallback className="text-xs">{getInitials(profile?.full_name) || 'U'}</AvatarFallback></Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60" lang={lang}>
                <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
                <DropdownMenuItem asChild><Link href="/profile"><User className="me-2 h-4 w-4" />{t('Your profile')}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/settings"><Settings className="me-2 h-4 w-4" />{t('Settings')}</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{t('Appearance')}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
                  {THEMES.map(({ value, label, icon: Icon }) => (
                    <DropdownMenuRadioItem key={value} value={value} onSelect={(event) => event.preventDefault()}><Icon className="me-2 h-4 w-4" />{t(label)}</DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={signOut}><LogOut className="me-2 h-4 w-4" />{t('Sign out')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Pages that are only in English, such as the privacy notice, set their own direction. */}
        <Enter key={router.pathname} lang={lang} dir={dir} distance={6} id="content" tabIndex={-1} className="min-w-0 flex-1 pb-20 outline-none lg:pb-0">{children}</Enter>
      </div>

      <nav aria-label={t('Quick links')} lang={lang} dir={dir} className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="group/marked relative isolate mx-auto flex h-16 max-w-lg items-stretch">
          <li aria-hidden className="contents"><ActiveMark line active="li:has([aria-current=page])" className="top-0 h-0.5 bg-foreground" /></li>
          {PHONE.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href} className="flex-1">
                <Link href={item.href} aria-current={active ? 'page' : undefined}
                  className={cn('flex h-full flex-col items-center justify-center gap-1 text-xs', active ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                  <item.icon aria-hidden className="h-5 w-5" /><span className="whitespace-nowrap">{t(item.label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

export default AppShell;
