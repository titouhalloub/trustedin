import { PageHeader } from '@/components/PageHeader';
import { useState, useEffect, useCallback } from 'react';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { listSubscriptionProfiles, type SubscriptionProfile as Profile } from '@/lib/adminLists';
import { PAID_PLAN_NAMES as planOptions } from '@/lib/plans';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { GetServerSidePropsContext } from 'next';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { useToast } from '@/components/ui/use-toast';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';
import { useVisitorT } from '@/components/platform/visitor';

const UserSubscriptionRow = ({ profile, onUpdate }: { profile: Profile, onUpdate: () => void }) => {
  const { t, date, label } = useVisitorT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [selectedPlan, setSelectedPlan] = useState(profile.subscription?.plan_name || planOptions[0]);
  const [isLoading, setIsLoading] = useState(false);

  const handleAction = async (action: 'start_trial' | 'start_subscription') => {
    setIsLoading(true);
    const { error } = await supabase.rpc('admin_update_subscription', {
      p_user_id: profile.id,
      p_plan_name: selectedPlan,
      p_action: action,
    });

    if (error) {
      toast({ title: t('Error updating subscription'), description: t(error.message), variant: 'destructive' });
    } else {
      toast({ title: t('Subscription updated successfully!') });
      onUpdate(); // Refresh the list
    }
    setIsLoading(false);
  };

  const getStatusVariant = (status: string | undefined) => {
    switch (status) {
      case 'active':
      case 'trialing':
        return 'success';
      case 'canceled':
        return 'destructive';
      default:
        return 'secondary';
    }
  };

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">{profile.full_name}</div>
        <div className="text-sm text-muted-foreground">{profile.email}</div>
      </TableCell>
      <TableCell>
        {profile.subscription ? (
          <div className="flex flex-col">
            <Badge variant={getStatusVariant(profile.subscription.status)} className="w-fit">
              {profile.subscription.plan_name} ({label(profile.subscription.status)})
            </Badge>
            <span className="text-xs text-muted-foreground mt-1">
              {profile.subscription.current_period_ends_at ? t('Ends on {date}', { date: date(profile.subscription.current_period_ends_at) }) : t('No end date')}
            </span>
          </div>
        ) : (
          <Badge variant="outline">{t('No Subscription')}</Badge>
        )}
      </TableCell>
      <TableCell className="text-end">
        <div className="flex items-center justify-end gap-2">
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <>
              <Select value={selectedPlan} onValueChange={setSelectedPlan}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder={t('Select a plan')} />
                </SelectTrigger>
                <SelectContent>
                  {planOptions.map(plan => <SelectItem key={plan} value={plan}>{plan}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="secondary" onClick={() => handleAction('start_trial')}>{t('Grant 7-Day Trial')}</Button>
              <Button size="sm" onClick={() => handleAction('start_subscription')}>{t('Activate Paid Sub')}</Button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
};

export default function AdminSubscriptionsPage({ profiles, ssrError }: { profiles: Profile[], ssrError?: string }) {
  const { t } = useVisitorT();
  const [searchTerm, setSearchTerm] = useState('');
  const supabase = useSupabaseClient();
  const { toast } = useToast();

  // The page now relies on getServerSideProps for data fetching.
  // We can add a refresh function if needed, but the initial client-side fetch is removed.
  const refreshProfiles = () => {
    // This will re-run getServerSideProps
    window.location.reload();
  };

  const filteredProfiles = profiles.filter(p =>
    p.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <main className="page">
      <PageHeader title={t('Subscriptions')} description={t('Switch a plan on after a Wise payment, or give a free trial.')} back={{ href: '/admin', label: t('Admin') }} />
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <Input
            placeholder={t('Name or email')} aria-label={t('Search by name or email')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="mb-4 max-w-sm"
          />
          {ssrError ? (
            <div className="text-center py-10 text-destructive">
              <p>{t('Error loading users: {ssrError}', { ssrError })}</p>
              <Button onClick={refreshProfiles} className="mt-4">{t('Try again')}</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('User')}</TableHead>
                  <TableHead>{t('Current Subscription')}</TableHead>
                  <TableHead className="text-end">{t('Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProfiles.map(profile => (
                  <UserSubscriptionRow key={profile.id} profile={profile} onUpdate={refreshProfiles} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const { data: { user } } = await createPagesServerClient(ctx).auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') return { notFound: true };

  try {
    return { props: { profiles: await listSubscriptionProfiles(admin) } };
  } catch (error: any) {
    console.error('Error loading subscriptions:', error?.message);
    return { props: { profiles: [], ssrError: 'The subscriptions could not be loaded.' } };
  }
};
