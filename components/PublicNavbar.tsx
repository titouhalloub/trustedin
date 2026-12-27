import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@supabase/auth-helpers-react';
import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Menu, X } from 'lucide-react';

const LINKS = [
  { href: '/#features', label: 'What you get' },
  { href: '/#report', label: 'How it works' },
  { href: '/subscriptions', label: 'Pricing' },
];

const FOCUSABLE = 'a[href], button:not([disabled])';

export const PublicNavbar = () => {
  const session = useSession();
  const links = session ? LINKS.filter((link) => !link.href.startsWith('/#')) : [...LINKS, { href: '/auth', label: 'Sign in' }];
  const main = session ? { href: '/feed', label: 'Open Trustedin' } : { href: '/auth?view=sign_up', label: 'Create profile' };
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  const close = () => setIsMenuOpen(false);

  // Lock page scroll while the menu is open.
  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMenuOpen]);

  // Escape closes the menu; focus moves into it on open and back to the button on close.
  useEffect(() => {
    if (isMenuOpen) {
      wasOpen.current = true;
      panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') close();
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      openButton.current?.focus();
    }
  }, [isMenuOpen]);

  // Keep Tab inside the open menu.
  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo className="hidden sm:inline-flex" />
        <Logo variant="mark" className="sm:hidden" />

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-sm text-muted-foreground hover:text-foreground">
              {l.label}
            </Link>
          ))}
          <Button asChild>
            <Link href={main.href}>{main.label}</Link>
          </Button>
        </nav>

        {/* Mobile menu button */}
        <Button
          ref={openButton}
          onClick={() => setIsMenuOpen(true)}
          variant="ghost"
          size="icon"
          className="h-11 w-11 md:hidden"
          aria-label="Open menu"
          aria-expanded={isMenuOpen}
          aria-controls="mobile-menu"
        >
          <Menu className="h-6 w-6" />
        </Button>
      </div>

      {/* Mobile menu: unreachable by keyboard and screen readers while closed */}
      {isMenuOpen && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={close} aria-hidden="true" />}
      <div
        id="mobile-menu"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!isMenuOpen}
        inert={!isMenuOpen}
        onKeyDown={trapTab}
        className={`fixed right-0 top-0 z-50 h-full w-72 max-w-[85vw] border-l bg-background transition-[transform,visibility] duration-300 ease-in-out motion-reduce:transition-none md:hidden ${
          isMenuOpen ? 'visible translate-x-0 shadow-modal' : 'invisible translate-x-full'
        }`}
      >
        <div className="flex justify-end p-3">
          <Button onClick={close} variant="ghost" size="icon" className="h-11 w-11" aria-label="Close menu">
            <X className="h-6 w-6" />
          </Button>
        </div>
        <nav className="flex flex-col px-3" aria-label="Mobile">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={close}
              className="flex min-h-12 items-center rounded-md px-3 text-base font-medium hover:bg-accent"
            >
              {l.label}
            </Link>
          ))}
          <Button asChild size="lg" className="mt-4 h-12">
            <Link href={main.href} onClick={close}>
              {main.label}
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
};
