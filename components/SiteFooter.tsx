import Link from 'next/link';
import { rich, useVisitorT } from '@/components/platform/visitor';
import { BRAND } from '@/lib/brand';

const LINKS = [
  { href: '/subscriptions', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
];

export function SiteFooter() {
  const parent = BRAND.parent;
  const { t, lang, dir } = useVisitorT();
  return (
    <footer lang={lang} dir={dir} className="border-t bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {BRAND.name}
          {parent && <>{rich(t(', a {name} solution'), { name: <a href={parent.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">{parent.name}</a> })}</>}
        </p>
        <nav aria-label={t('Footer')} className="flex flex-wrap gap-x-6 gap-y-2">
          {LINKS.map((link) => <Link key={link.href} href={link.href} className="hover:text-foreground">{t(link.label)}</Link>)}
        </nav>
      </div>
    </footer>
  );
}
