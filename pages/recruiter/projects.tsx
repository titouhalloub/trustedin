import { PlatformPage, useT } from '@/components/platform/kit';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { ProjectManagement } from '@/components/recruiter/ProjectManagement';

const ProjectsPage = () => {
  const { t } = useT();
  return (
    <RecruiterDashboardLayout>
      <PlatformPage inner title={t('Projects')}>
        <ProjectManagement />
      </PlatformPage>
    </RecruiterDashboardLayout>
  );
};

export default ProjectsPage;