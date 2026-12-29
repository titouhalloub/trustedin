import { PlatformPage, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { AnalyticsDashboard } from '@/components/recruiter/AnalyticsDashboard';

const AnalyticsPage = () => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Analytics')}>
        <AnalyticsDashboard />
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export default AnalyticsPage;
