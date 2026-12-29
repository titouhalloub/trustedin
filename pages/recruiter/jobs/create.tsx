import RecruiterDashboardLayout from '../RecruiterDashboardLayout';
import { PlatformPage, useT } from '@/components/platform/kit';
import withSubscription from '@/components/withSubscription';
import { CreateJobForm } from '@/components/recruiter/CreateJobForm';

const CreateJobPage = () => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Create a new job')}>
        <CreateJobForm />
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export default withSubscription(CreateJobPage);
