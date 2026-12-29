import Link from 'next/link';
import { useRouter } from 'next/router';
import { ActiveMark } from '@/components/motion';
import { usePendingPath } from '@/components/motion/progress';
import { useT } from '@/components/platform/kit';

const TABS = [
  { href: '/org', label: 'Overview' },
  { href: '/org/members', label: 'Team' },
  { href: '/org/import', label: 'Import candidates' },
  { href: '/org/board', label: 'Hiring board' },
  { href: '/org/people', label: 'People' },
  { href: '/org/roles', label: 'Roles' },
  { href: '/org/training', label: 'Training needs' },
  { href: '/org/workforce', label: 'Workforce plan' },
  { href: '/org/credentials', label: 'Partner credentials' },
  { href: '/org/proof-desk', label: 'Partner desk' },
  { href: '/org/after-hire', label: 'After hiring' },
  { href: '/org/test-quality', label: 'Test quality' },
];

/** Tab strip shared by every organization page. */
export default function OrgNav() {
  const router = useRouter(); const pathname = usePendingPath() ?? router.pathname; const { t, lang, dir } = useT();
  const here = (href: string) => pathname === href || (href !== '/org' && pathname.startsWith(`${href}/`));
  return (
    <nav aria-label={t('Organization')} lang={lang} dir={dir} className="group/marked relative isolate mb-6 flex gap-5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b text-sm">
      <ActiveMark line active="[aria-current=page]" name="org" className="bottom-0 h-0.5 bg-foreground" />
      {TABS.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={here(tab.href) ? 'page' : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 py-2.5 ${here(tab.href) ? 'border-foreground font-medium group-data-[marked]/marked:border-transparent' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
