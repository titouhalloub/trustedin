import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { PublicNavbar } from '@/components/PublicNavbar';
import { SiteFooter } from '@/components/SiteFooter';
import { TrustScorePreview } from '@/components/TrustScorePreview';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';

const STEPS = [
  { title: 'Confirm who you are', text: 'Check your identity document once. Until then your score cannot go above 399.' },
  { title: 'Ask people who know your work', text: 'Managers and colleagues confirm your experience by email or from their own account.' },
  { title: 'Share the report', text: 'Send a private link to a client or recruiter. You can switch it off at any time.' },
];

const AUDIENCES = [
  { title: 'For professionals', text: 'Show evidence next to your experience, connect with people you worked with, and apply to jobs with one profile.' },
  { title: 'For recruiters', text: 'Search by skill, place and Trust Score, run a hiring board with your team, and see what is confirmed and what is self-reported.' },
];

export default function Home() {
  const parent = BRAND.parent;
  const section = 'mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20';
  return (
    <div className="min-h-screen bg-background">
      <Head>
        <title>{`${BRAND.name}: trust you can show`}</title>
        <meta key="description" name="description" content="A professional profile with a Trust Score, and the evidence behind it." />
      </Head>
      <PublicNavbar />
      <main>
        <section className={`${section} grid items-center gap-12 lg:grid-cols-[1.1fr_1fr] lg:py-28`}>
          <div>
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.04em] [text-wrap:balance] sm:text-6xl">Trust you can show, not just claim.</h1>
            <p className="mt-6 max-w-[52ch] text-lg leading-7 text-muted-foreground">A professional profile with a Trust Score from 0 to 1,000, and the evidence behind every point.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/auth?view=sign_up">Create your profile</Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="#report">See how it works</Link></Button>
            </div>
          </div>
          <TrustScorePreview />
        </section>

        <section id="report" className="scroll-mt-16 border-t bg-card">
          <div className={section}>
            <h2 className="max-w-2xl text-3xl font-semibold tracking-[-0.03em]">Three steps to a report people can check</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="border-t pt-5"><span className="font-mono text-sm text-muted-foreground">{index + 1}</span><h3 className="mt-3 text-base font-semibold">{step.title}</h3><p className="mt-1.5 text-sm leading-6 text-muted-foreground">{step.text}</p></li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="scroll-mt-16 border-t">
          <div className={`${section} grid gap-12 md:grid-cols-2`}>
            {AUDIENCES.map((item) => <div key={item.title}><h2 className="text-2xl font-semibold tracking-[-0.03em]">{item.title}</h2><p className="mt-3 max-w-[52ch] leading-7 text-muted-foreground">{item.text}</p></div>)}
          </div>
        </section>

        {parent && (
          <section id="about" className="scroll-mt-16 border-t bg-card">
            <div className={section}>
              <h2 className="text-2xl font-semibold tracking-[-0.03em]">Built by {parent.name}</h2>
              <p className="mt-3 max-w-[65ch] leading-7 text-muted-foreground">{parent.description}</p>
              <Button asChild variant="outline" className="mt-6"><a href={parent.url} target="_blank" rel="noopener noreferrer">Visit {parent.name}</a></Button>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const { data: { user } } = await createPagesServerClient(ctx).auth.getUser();
  return user ? { redirect: { destination: '/feed', permanent: false } } : { props: {} };
};
