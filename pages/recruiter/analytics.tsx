import { PageHeader } from '@/components/PageHeader';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { AnalyticsDashboard } from '@/components/recruiter/AnalyticsDashboard';

const AnalyticsPage = () => {
  return (
    <RecruiterDashboardLayout>
      <PageHeader title="Analytics" />
      <AnalyticsDashboard />
    </RecruiterDashboardLayout>
  );
};

export default AnalyticsPage;
