import { Reveal } from '@/components/motion';
import Head from 'next/head';
import { Check } from 'lucide-react';
import { useUser } from '@supabase/auth-helpers-react';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { clearAccessCache } from '@/hooks/useSubscriptionStatus';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui/use-toast';
import { rich, useVisitorT } from '@/components/platform/visitor';
import { SiteFooter } from '@/components/SiteFooter';
import { PublicNavbar } from '@/components/PublicNavbar';
// Temporary flag to switch between Stripe and Wise
const USE_WISE_PAYMENTS = true;

// Data for the plans, structured for easy rendering
const networkingPlans = [
  {
    name: 'Starter',
    price: 'Free',
    priceDetail: '',
    bestFor: 'New users exploring Trustedin',
    features: [
      'Create & verify profile',
      'Limited connections (up to 100)',
      'Basic credibility score',
      'Visibility in searches (limited)',
    ],
    cta: 'Start free',
    href: '/auth',
    priceId: null, // No price for free plan
    wiseLink: null,
  },
  {
    name: 'Pro / Growth',
    price: '$19',
    priceDetail: '/month',
    bestFor: 'Freelancers & professionals building reach',
    features: [
      'Unlimited connections',
      'Profile analytics (views, trust signals, credibility trends)',
      '10 outreach credits/month',
      'Advanced profile customization (planned)',
      'Priority in search results',
    ],
    cta: 'Choose Pro',
    highlight: true,
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID, // Example: Use environment variables
    wiseLink: 'https://wise.com/pay/r/-kVtfGgtpVe_18w', // Temporary Wise link for Pro plan
  },
  {
    name: 'Business',
    price: '$59',
    priceDetail: '/month',
    bestFor: 'Companies & agencies growing brand presence',
    features: [
      'Unlimited connections & outreach',
      'Team/company profiles',
      'Review & endorsement management',
      'Advanced analytics dashboard',
      '50 outreach credits/month',
      'Exportable reports (planned)',
    ],
    cta: 'Choose Business',
    priceId: process.env.NEXT_PUBLIC_STRIPE_BUSINESS_PRICE_ID, // Example: Use environment variables
    wiseLink: 'https://wise.com/pay/r/trPru4Eom1g0Am8', // Temporary Wise link for Business plan
  },
];

const recruiterPlans = [
  {
    name: 'Recruiter Starter',
    price: '$69',
    priceDetail: '/month',
    bestFor: 'Individual recruiters or boutique firms',
    features: [
      '1 seat',
      '100 candidate outreach credits/month',
      'Advanced candidate search (filters + Boolean)',
      'Candidate pipeline (up to 5,000 saved profiles)',
      'Basic ATS integration (planned)',
      'Analytics dashboard',
      'Monetization via candidate verification: earn per request (limit: 50 verifications/month) (planned)',
    ],
    cta: 'Choose Starter',
    priceId: process.env.NEXT_PUBLIC_STRIPE_RECRUITER_STARTER_PRICE_ID, // Example: Use environment variables
    wiseLink: 'https://wise.com/pay/r/l5nyonq1_Lsmfzw',
  },
  {
    name: 'Recruiter Pro',
    price: '$129',
    priceDetail: '/month',
    bestFor: 'Recruiting teams & SMBs hiring at scale',
    features: [
      '3 seats included',
      '200 outreach credits/month',
      'Full advanced search & insights (skills, open-to-work, trust signals)',
      'Unlimited saved projects/candidates',
      'Job slot integration',
      'Team collaboration tools',
      'Priority support',
      'Monetization via candidate verification: higher earning potential (limit: 200 verifications/month) (planned)',
    ],
    cta: 'Choose Pro',
    highlight: true,
    priceId: process.env.NEXT_PUBLIC_STRIPE_RECRUITER_PRO_PRICE_ID, // Example: Use environment variables
    wiseLink: 'https://wise.com/pay/r/26oaggZkzT0h4dE',
  },
  {
    name: 'Recruiter Enterprise',
    price: '$499',
    priceDetail: '/month',
    bestFor: 'Enterprises & large recruiting agencies',
    features: [
      '5 seats included (extra seats $150/month)',
      '500+ outreach credits/month',
      'Unlimited candidate pool & pipelines',
      'Enterprise ATS & HR integrations (planned)',
      'Advanced analytics & team dashboards',
      'Dedicated account manager',
      'White-label & API access (planned)',
      'Monetization via candidate verification: unlimited earning potential (no cap on verifications) (planned)',
    ],
    cta: 'Contact Sales',
    priceId: process.env.NEXT_PUBLIC_STRIPE_RECRUITER_ENTERPRISE_PRICE_ID, // Example: Use environment variables
    href: '/contact?topic=sales',
    wiseLink: null,
  },
];


// A reusable component to render a single plan card
const PlanCard = ({ plan, highlight = false }: { plan: any, highlight?: boolean }) => {
  const [isStartingTrial, setIsStartingTrial] = useState(false);
  const user = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useVisitorT();

  const handleChoosePlan = () => {
    // For paid plans with a Wise link, open it in a new tab
    if (plan.wiseLink && USE_WISE_PAYMENTS) {
      window.open(plan.wiseLink, '_blank', 'noopener,noreferrer');
    } else if (plan.href) { // Free plan and plans sold by the sales team
      router.push(plan.href);
    }
  };

  const handleStartTrial = async () => {
    if (!user) {
      // If user is not logged in, redirect them to the auth page.
      router.push('/auth');
      return;
    }

    setIsStartingTrial(true);
    const res = await fetch('/api/user/start-trial', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ plan_name: plan.name }),
    });

    if (res.ok) {
      clearAccessCache();
      toast({
        title: t('Your trial has started'),
        description: t('You are now on a trial for the {plan} plan.', { plan: plan.name }),
      });
      // Redirect to a relevant page, like the feed or profile.
      router.push('/feed');
    } else {
      const error = await res.json();
      toast({ title: t('The trial did not start'), description: t(error.error || 'Something went wrong. Please try again.'), variant: 'destructive' });
    }
    setIsStartingTrial(false);
  };

  return (
    <Card className={cn('flex flex-col', highlight && 'shadow-menu ring-1 ring-foreground')}>
      <CardHeader>
        <CardTitle><bdi>{plan.name}</bdi></CardTitle>
        <CardDescription>{t(plan.bestFor)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <p className="flex items-baseline gap-1"><span className="text-4xl font-semibold tabular-nums tracking-[-0.04em] rtl:tracking-normal"><bdi>{t(plan.price)}</bdi></span><span className="text-sm text-muted-foreground">{plan.priceDetail && t(plan.priceDetail)}</span></p>
        <div className="mt-5 grid gap-2">
          <Button onClick={handleChoosePlan} variant={highlight ? 'default' : 'outline'} className="h-auto min-h-9 min-w-0 whitespace-normal">{t(plan.cta)}</Button>
          {plan.price !== 'Free' && <Button onClick={handleStartTrial} variant="ghost" className="h-auto min-h-9 min-w-0 whitespace-normal" disabled={isStartingTrial}>{isStartingTrial ? t('Starting…') : t('Start a free trial')}</Button>}
        </div>
        <ul className="mt-5 space-y-2.5 border-t pt-5">
          {plan.features.map((feature: string) => (
            <li key={feature} className="flex items-start gap-2 text-sm"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />{t(feature)}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
};

export default function PricingPage() {
  const { t, lang, dir } = useVisitorT();
  const groups = [{ title: 'For your own profile', plans: networkingPlans }, { title: 'For recruiting', plans: recruiterPlans }];
  return (
    <div className="min-h-screen bg-background">
      <Head><title>{`${t('Pricing')} · Trustedin`}</title></Head>
      <PublicNavbar />
      <main lang={lang} dir={dir} className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl rtl:tracking-normal">{t('Pricing')}</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">{t('Start free. Payments open on Wise in a new tab: use the email of your account as the reference, and our team switches the plan on by hand after the payment arrives.')}</p>
        {groups.map((group) => (
          <section key={group.title} className="mt-12">
            <h2 className="mb-5 text-xl font-semibold tracking-[-0.4px] rtl:tracking-normal">{t(group.title)}</h2>
            <div className="grid gap-6 lg:grid-cols-3">{group.plans.map((plan, index) => <Reveal key={plan.name} index={index} className="grid" whileHover={{ y: -4, transition: { duration: 0.2 } }}><PlanCard plan={plan} highlight={(plan as any).highlight} /></Reveal>)}</div>
          </section>
        ))}
        <p className="mt-12 border-t pt-6 text-sm text-muted-foreground">{t('Need something else?')} <Link href="/contact?topic=sales" className="text-link hover:underline">{t('Talk to sales')}</Link></p>
      </main>
      <SiteFooter />
    </div>
  );
}
