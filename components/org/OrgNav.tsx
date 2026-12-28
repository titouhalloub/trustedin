import Link from 'next/link';
import { useRouter } from 'next/router';

const TABS = [
  { href: '/org', label: 'Overview' },
  { href: '/org/members', label: 'Team' },
  { href: '/org/import', label: 'Import candidates' },
  { href: '/org/board', label: 'Hiring board' },
  { href: '/org/credentials', label: 'Partner credentials' },
  { href: '/org/proof-desk', label: 'Partner desk' },
  { href: '/org/after-hire', label: 'After hiring' },
  { href: '/org/test-quality', label: 'Test quality' },
];

/** Tab strip shared by every organization page. */
export default function OrgNav() {
  const { pathname } = useRouter();
  return (
    <nav aria-label="Organization" className="mb-6 flex gap-5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b text-sm">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? 'page' : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 py-2.5 ${pathname === t.href ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
