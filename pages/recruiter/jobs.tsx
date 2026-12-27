import { PageHeader } from '@/components/PageHeader';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { JobPostings } from '@/components/recruiter/JobPostings';

const JobPostingsPage = () => {
  return (
    <RecruiterDashboardLayout>
      <PageHeader title="Jobs you published" />
      <JobPostings />
    </RecruiterDashboardLayout>
  );
};

export default JobPostingsPage;
