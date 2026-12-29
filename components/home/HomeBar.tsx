import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Menu, Moon, Sun } from 'lucide-react';
import Logo from '@/components/Logo';
import { VisitorLanguage, useVisitorT } from '@/components/platform/visitor';
import { BRAND } from '@/lib/brand';
import { useTheme } from '@/lib/theme';

const PRODUCT = [
  { href: '#features', label: 'What you get' },
  { href: '#report', label: 'How it works' },
  { href: '#recruiters', label: 'For recruiters' },
  { href: '#more', label: 'Papos, messages and more' },
];
const PAGES = [
  { href: '/subscriptions', label: 'Pricing' },
  { href: '/contact', label: 'Contact' },
  ...(BRAND.parent ? [{ href: '#about', label: 'About' }] : []),
];

function ThemeButton() {
  const { setTheme } = useTheme(); const { t } = useVisitorT();
  const toggle = () => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  return (
    <button type="button" onClick={toggle} className="home-button home-theme" data-variant="secondary" data-size="small" aria-label={t('Switch between light and dark')} title={t('Switch between light and dark')}>
      <Sun aria-hidden size={16} /><Moon aria-hidden size={16} />
    </button>
  );
}

/** Header of the home page: menus close on Escape, on a click outside and when focus leaves them. */
export function HomeBar() {
  const bar = useRef<HTMLElement>(null);
  const { t } = useVisitorT();

  useEffect(() => {
    const node = bar.current;
    if (!node) return;
    const menus = Array.from(node.querySelectorAll('details'));
    const close = (except?: Element | null) => menus.forEach((menu) => { if (menu !== except) menu.open = false; });
    const onScroll = () => node.toggleAttribute('data-scrolled', window.scrollY > 1);
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest('select')) return;
      close(target.closest('summary') ? target.closest('details') : null);
    };
    const onFocus = (event: FocusEvent) => { close((event.target as Element).closest('details')); };
    const onKey = (event: KeyboardEvent) => {
      const open = menus.find((menu) => menu.open);
      if (event.key !== 'Escape' || !open) return;
      open.querySelector('summary')?.focus();
      close();
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('click', onClick);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const signIn = <Link href="/auth" className="home-button" data-variant="secondary" data-size="small">{t('Sign in')}</Link>;
  const signUp = <Link href="/auth?view=sign_up" className="home-button" data-size="small">{t('Create profile')}</Link>;

  return (
    <header className="home-bar" ref={bar}>
      <div className="home-wrap">
        <Logo />
        <nav className="home-nav" aria-label={t('Main menu')}>
          <details>
            <summary>{t('Product')}</summary>
            <div className="home-popover material-menu">{PRODUCT.map((link) => <a key={link.href} href={link.href}>{t(link.label)}</a>)}</div>
          </details>
          {PAGES.map((link) => <Link key={link.href} href={link.href}>{t(link.label)}</Link>)}
        </nav>
        <div className="home-tools"><VisitorLanguage /><ThemeButton />{signIn}{signUp}</div>
        <div className="home-mobile">
          <ThemeButton />
          <details className="home-toggle">
            <summary aria-label={t('Menu')}><Menu aria-hidden size={22} /></summary>
            <nav className="home-popover material-menu" aria-label={t('Menu')}>
              {[...PRODUCT, ...PAGES].map((link) => <Link key={link.href} href={link.href}>{t(link.label)}</Link>)}
              <Link href="/auth">{t('Sign in')}</Link>
              <Link href="/auth?view=sign_up">{t('Create profile')}</Link>
              <VisitorLanguage className="mx-3 my-2 w-auto" />
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
