import { PlatformPage, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { JobPostings } from '@/components/recruiter/JobPostings';

const JobPostingsPage = () => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Jobs you published')}>
        <JobPostings />
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export default JobPostingsPage;
