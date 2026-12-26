import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield, Users, Zap } from 'lucide-react';
import Link from 'next/link';
import { PublicNavbar } from '@/components/PublicNavbar';
import { TrustScorePreview } from '@/components/TrustScorePreview';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { BRAND } from '@/lib/brand';

const FEATURES = [
  {
    icon: Shield,
    title: 'Verified Trust',
    text: 'Profiles scored with LinkedIn and GitHub insights. No fake accounts, only real credibility.',
  },
  {
    icon: Users,
    title: 'Networking Confidence',
    text: 'Connect with confidence. Every connection has a transparent trust score.',
  },
  {
    icon: Zap,
    title: 'Opportunities Faster',
    text: 'Let recruiters and collaborators filter by trustworthiness. No wasted time.',
  },
];

export default function Home() {
  const parent = BRAND.parent;
  return (
    <div className="min-h-screen bg-background">
      <PublicNavbar />

      {/* Hero: one flat deep blue, with the score as the proof */}
      <section className="bg-deep text-white dark:bg-card">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            {parent && (
              <p className="mb-4 text-sm font-medium uppercase tracking-wide text-white/70">
                A{' '}
                <a
                  href={parent.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-white"
                >
                  {parent.name}
                </a>{' '}
                solution
              </p>
            )}
            <h1 className="mb-5 text-4xl font-extrabold leading-[1.08] tracking-tight [text-wrap:balance] sm:text-5xl">
              Trust you can show, not just claim.
            </h1>
            <p className="mb-8 max-w-[60ch] text-lg text-white/80">
              Build your reputation with verified data from LinkedIn, GitHub and beyond. Trustedin scores your
              profile so opportunities find you faster.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 bg-spark px-6 font-semibold text-spark-foreground hover:bg-spark/90">
                <Link href="/auth?view=sign_up">Create my account</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 border-white/50 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="#report">See an example report</Link>
              </Button>
            </div>
          </div>
          <TrustScorePreview />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="mb-10 text-3xl font-bold tracking-tight">Why Trustedin?</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <Card key={title} className="shadow-card transition hover:-translate-y-0.5 hover:shadow-glow active:translate-y-0">
              <CardHeader>
                <div className="mb-2 grid h-11 w-11 place-items-center rounded-lg bg-accent text-primary">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <CardTitle>{title}</CardTitle>
              </CardHeader>
              <CardContent className="max-w-[60ch] text-muted-foreground">{text}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Who is behind it */}
      {parent && (
        <section id="about" className="scroll-mt-16 border-t bg-card">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">Built by {parent.name}</p>
            <h2 className="mb-4 text-2xl font-bold tracking-tight sm:text-3xl">{parent.tagline}</h2>
            <p className="mb-6 max-w-[65ch] text-lg text-muted-foreground">{parent.description}</p>
            <Button asChild variant="outline" size="lg" className="h-12 px-6 font-semibold">
              <a href={parent.url} target="_blank" rel="noopener noreferrer">
                Visit {parent.name}
              </a>
            </Button>
          </div>
        </section>
      )}

      {/* Trust Report */}
      <section id="report" className="scroll-mt-16 border-y bg-card">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2">
          <div>
            <h2 className="mb-4 text-3xl font-bold tracking-tight">Your Trust Report</h2>
            <p className="mb-6 max-w-[60ch] text-lg text-muted-foreground">
              Your Trust Report combines LinkedIn achievements, GitHub contributions and network authenticity into a
              single <span className="font-semibold text-foreground">Trust Score</span>, and always shows the sources
              behind it.
            </p>
            <Button asChild size="lg" className="h-12 px-6 font-semibold">
              <Link href="/auth?view=sign_up">Create my account</Link>
            </Button>
          </div>
          <TrustScorePreview />
        </div>
      </section>

      {/* Final call to action */}
      <section id="signup" className="bg-primary text-primary-foreground">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="mb-3 text-3xl font-bold tracking-tight">Join Trustedin today</h2>
          <p className="mb-8 max-w-[60ch] text-primary-foreground/85">
            Build your trust profile in minutes and unlock better opportunities.
          </p>
          <Button asChild size="lg" className="h-12 bg-spark px-6 font-semibold text-spark-foreground hover:bg-spark/90">
            <Link href="/auth?view=sign_up">Create my account</Link>
          </Button>
        </div>
      </section>

      <footer className="bg-card py-6 text-center text-sm text-muted-foreground">
        <p>
          © {new Date().getFullYear()} {BRAND.name}
          {parent && (
            <>
              , a{' '}
              <a href={parent.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">
                {parent.name}
              </a>{' '}
              solution
            </>
          )}
          . All rights reserved.
        </p>
        {parent && (
          <p className="mt-1">
            <a href={`mailto:${parent.contactEmail}`} className="underline underline-offset-4 hover:text-foreground">
              {parent.contactEmail}
            </a>
          </p>
        )}
      </footer>
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    // If logged in, redirect to their profile page.
    return { redirect: { destination: '/profile', permanent: false } };
  }
  // If not logged in, the landing page will be rendered.
  return { props: {} };
};
