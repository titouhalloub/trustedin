import Head from 'next/head';
import type { ReactNode } from 'react';
import { PublicNavbar } from '@/components/PublicNavbar';
import { SiteFooter } from '@/components/SiteFooter';
import { useVisitorT } from '@/components/platform/visitor';
import { BRAND } from '@/lib/brand';

/** Frame for pages anyone can read: the public menu, a readable column and the footer. */
export function PublicPage({ title, description, english, children }: { title: string; description?: string; /** This page exists in English only. */ english?: boolean; children: ReactNode }) {
  const { lang, dir } = useVisitorT();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Head>
        <title>{`${title} | ${BRAND.name}`}</title>
        {description && <meta key="description" name="description" content={description} />}
      </Head>
      <PublicNavbar />
      <main lang={english ? 'en' : lang} dir={english ? 'ltr' : dir} className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] rtl:tracking-normal sm:text-4xl">{title}</h1>
        {description && <p className="mt-3 text-muted-foreground">{description}</p>}
        <div className="mt-8">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export interface LegalSection { heading: string; body?: string; items?: string[] }

export function LegalSections({ updated, sections }: { updated: string; sections: LegalSection[] }) {
  return (
    <div className="space-y-8">
      <p role="note" className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">
        Draft, last changed on {updated}. This text is waiting for a legal review and may change.
      </p>
      {sections.map((section) => (
        <section key={section.heading}>
          <h2 className="text-xl font-semibold tracking-[-0.03em]">{section.heading}</h2>
          {section.body && <p className="mt-2 leading-7 text-muted-foreground">{section.body}</p>}
          {section.items && <ul className="mt-2 list-disc space-y-1 ps-5 leading-7 text-muted-foreground">{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}
