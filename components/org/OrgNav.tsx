import Link from 'next/link';
import { useRouter } from 'next/router';

const TABS = [
  { href: '/org', label: 'Overview' },
  { href: '/org/members', label: 'Team' },
  { href: '/org/import', label: 'Import candidates' },
  { href: '/org/board', label: 'Hiring board' },
  { href: '/org/credentials', label: 'Partner credentials' },
];

/** Tab strip shared by every organization page. */
export default function OrgNav() {
  const { pathname } = useRouter();
  return (
    <nav aria-label="Organization" className="mb-4 flex flex-wrap gap-1 border-b pb-2 text-sm">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? 'page' : undefined}
          className={`rounded-md px-3 py-1.5 hover:bg-muted ${pathname === t.href ? 'bg-muted font-medium text-primary' : 'text-muted-foreground'}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
