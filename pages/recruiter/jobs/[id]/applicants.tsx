import { PlatformPage, useT } from '@/components/platform/kit';
import { GetServerSidePropsContext } from 'next';
import Link from 'next/link';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { canManageJob } from '@/lib/entitlements';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import RecruiterDashboardLayout from '../../RecruiterDashboardLayout';
import withSubscription from '@/components/withSubscription';
import { Button } from '@/components/ui/button';
import { CandidatePipeline } from '@/components/recruiter/CandidatePipeline';

const ApplicantsPage = ({ job }: { job: any }) => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Applicants: {job}', { job: job.title })} back={{ href: '/recruiter/jobs', label: t('Jobs') }} actions={<Button size="sm" variant="outline" asChild><Link href={`/recruiter/jobs/${job.id}/proofs`}>{t('Proofs from elsewhere')}</Link></Button>}>
        <CandidatePipeline applicants={job.applicants} />
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const id = Number(ctx.params?.id);
  const { data: { user } } = await createPagesServerClient(ctx).auth.getUser();
  if (!user) return { redirect: { destination: `/auth?redirect=${encodeURIComponent(ctx.resolvedUrl)}`, permanent: false } };
  if (!Number.isInteger(id)) return { notFound: true };

  const admin = createSupabaseAdminClient();
  const { data: job } = await admin.from('jobs').select('id, title, recruiter_id, organization_id').eq('id', id).maybeSingle();
  if (!job || !(await canManageJob(admin, user.id, job))) return { notFound: true };

  const { data: applicants, error } = await admin
    .from('job_applications')
    .select('id, status, created_at, candidate:profiles(id, username, full_name, avatar_url, headline, trust_score)')
    .eq('job_id', id)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) console.error('Error fetching applicants:', error.message);

  return {
    props: {
      job: { id: job.id, title: job.title, applicants: (applicants || []).filter((row) => row.candidate) },
    },
  };
};

export default withSubscription(ApplicantsPage);
