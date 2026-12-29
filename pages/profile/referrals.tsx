import { Rows } from '@/components/motion';
import { UserAvatar } from '@/components/UserAvatar';
import { EmptyState, PageHeader } from '@/components/PageHeader';
import { getBaseUrl } from '@/lib/baseUrl';
import { useState, useEffect } from 'react';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { useUser } from '@supabase/auth-helpers-react';
import Image from 'next/image';
import { Copy, Check, Users, DollarSign, Link as LinkIcon, Hourglass, TrendingUp, Gift, CheckCircle, Repeat, Zap } from 'lucide-react';

import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { getInitials } from '@/lib/utils';
import referralBanner from '@/assets/refferal_banner2.png';
import { useVisitorT } from '@/components/platform/visitor';

interface ReferralStats {
  referral_count: number;
  conversion_count: number;
  pending_earnings: number;
}

interface ReferredUser {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  username: string | null;
  has_converted: boolean;
}

interface ReferralsPageProps {
  referralCode: string | null;
  referralStats: ReferralStats;
  referredUsers: ReferredUser[];
}

const StatCard = ({ title, value, icon: Icon, color = 'purple' }: { title: string; value: string | number; icon: React.ElementType; color?: 'blue' | 'purple' | 'green' }) => (
  <Card className={`border ${color === 'blue' ? 'bg-blue-100 border-blue-200' : color === 'purple' ? 'bg-accent border-primary/20' : 'bg-green-100 border-green-200'}`}>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium text-foreground">{title}</CardTitle>
      <div className={`h-8 w-8 flex items-center justify-center rounded-md ${color === 'blue' ? 'bg-blue-200' : color === 'purple' ? 'bg-primary/20' : 'bg-green-200'}`}>
        <Icon className={`h-4 w-4 ${color === 'blue' ? 'text-blue-800' : color === 'purple' ? 'text-primary' : 'text-green-800'}`} />
      </div>
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-semibold mt-2">{value}</div>
    </CardContent>
  </Card>
);

export default function ReferralsPage({ referralCode, referralStats, referredUsers }: ReferralsPageProps) {
  const { t } = useVisitorT();
  const user = useUser();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  if (!user || !referralCode) {
    return <p role="status" className="page text-sm text-muted-foreground">{t('Loading…')}</p>;
  }

  const referralLink = `${getBaseUrl()}/auth?ref=${referralCode}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    toast({ title: t('Link copied') });
    setTimeout(() => setCopied(false), 2000);
  };

  const stats = [[t('People who joined'), referralStats.referral_count], [t('With a paid plan'), referralStats.conversion_count], [t('Estimated earnings'), `$${referralStats.pending_earnings.toFixed(2)}`]];

  return (
    <Layout>
      <PageHeader title={t('Referrals')} description={t('Share your link. You earn 30% of every subscription bought by people who joined with it, for as long as it stays active.')} />
      <div className="space-y-6">
        <div className="flex max-w-xl gap-2">
          <Input readOnly dir="ltr" aria-label={t('Your referral link')} value={referralLink} onFocus={(e) => e.target.select()} />
          <Button onClick={handleCopy}>{copied ? t('Copied') : t('Copy link')}</Button>
        </div>
        <dl className="grid gap-px overflow-hidden rounded-md bg-border shadow-card sm:grid-cols-3">
          {stats.map(([label, value]) => <div key={label} className="bg-card p-5"><dt className="text-[13px] text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums tracking-[-0.48px]">{value}</dd></div>)}
        </dl>
        <section>
          <h2 className="mb-3 text-base font-semibold">{t('People who joined with your link')}</h2>
          {referredUsers.length === 0 ? <EmptyState title={t('Nobody has joined yet')} /> : (
            <Rows className="divide-y rounded-md bg-card shadow-card">
              {referredUsers.map((person) => (
                <li key={person.id} className="flex items-center gap-3 p-4">
                  <UserAvatar name={person.full_name} src={person.avatar_url} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{person.full_name || t('Member')}</p>{person.username && <p className="truncate text-[13px] text-muted-foreground"><bdi>@{person.username}</bdi></p>}</div>
                  {person.has_converted && <Badge variant="success">{t('Paid plan')}</Badge>}
                </li>
              ))}
            </Rows>
          )}
        </section>
      </div>
    </Layout>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { redirect: { destination: '/auth', permanent: false } };
  }

  // Fetch the user's referral code from their profile
  let { data: profile } = await supabase
    .from('profiles')
    .select('referral_code')
    .eq('id', user.id)
    .single();

  // If no referral code exists yet, generate and save one.
  if (!profile?.referral_code) {
    // Use a simple but unique-enough code for now.
    const generatedCode = user.id.slice(0, 8);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ referral_code: generatedCode })
      .eq('id', user.id);

    if (updateError) {
      console.error("Error generating referral code:", updateError);
    }
    profile = { referral_code: generatedCode };
  }

  // Fetch all referrals made using the user's code, and join with the referred user's profile info.
  const { data: referrals, error: referralsError } = await supabase
    .from('referrals')
    .select(`
      referred_user_id,
      stripe_subscription_id,
      profiles:referred_user_id (
        id,
        full_name,
        username,
        avatar_url
      )
    `)
    .eq('referral_code_used', profile?.referral_code);

  if (referralsError) {
    console.error("Error fetching referrals:", referralsError);
  }

  const referredUsers: ReferredUser[] = (referrals || [])
    .map(r => {
      const profile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      return {
        id: profile?.id,
        full_name: profile?.full_name,
        avatar_url: profile?.avatar_url,
        username: profile?.username,
        has_converted: !!r.stripe_subscription_id,
      };
    })
    .filter(u => u.id); // Filter out any potential null profiles

  const referral_count = referredUsers.length;
  const conversion_count = referredUsers.filter(u => u.has_converted).length;

  // In a real app, this would be a SUM over a 'commissions' table.
  // For now, we can estimate it based on a fixed commission amount per conversion.
  const pending_earnings = conversion_count * (19 * 0.30); // Assuming $19/mo plan, 30% commission

  const referralStats: ReferralStats = {
    referral_count,
    conversion_count,
    pending_earnings,
  };

  return {
    props: {
      referralCode: profile?.referral_code || null,
      referralStats,
      referredUsers,
    },
  };
};

