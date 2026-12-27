import Link from 'next/link';
import { BRAND } from '@/lib/brand';

const LINKS = [
  { href: '/subscriptions', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
];

export function SiteFooter() {
  const parent = BRAND.parent;
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {BRAND.name}
          {parent && <>, a <a href={parent.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">{parent.name}</a> solution</>}
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {LINKS.map((link) => <Link key={link.href} href={link.href} className="hover:text-foreground">{link.label}</Link>)}
        </nav>
      </div>
    </footer>
  );
}
