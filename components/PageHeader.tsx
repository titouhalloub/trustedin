import type { ReactNode } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Enter } from '@/components/motion';
import { useVisitorT } from '@/components/platform/visitor';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** The page one level up. */
  back?: { href: string; label: string };
  /** Buttons at the end of the heading row. */
  actions?: ReactNode;
}

/** Heading row of a signed-in page. Also sets the browser tab title. */
export function PageHeader({ title, description, back, actions }: PageHeaderProps) {
  const { t } = useVisitorT();
  return (
    <header className="mb-6">
      <Head><title>{t('{title} · Trustedin', { title })}</title></Head>
      {back && <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />{back.label}</Link>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="page-title">{title}</h1>{description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Shown where a list has nothing in it, or a page is not available to this member. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Enter className="rounded-md border border-dashed px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </Enter>
  );
}
