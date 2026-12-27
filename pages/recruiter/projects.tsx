import { PageHeader } from '@/components/PageHeader';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { ProjectManagement } from '@/components/recruiter/ProjectManagement';

const ProjectsPage = () => {
  return (
    <RecruiterDashboardLayout>
      <PageHeader title="Projects" />
      <ProjectManagement />
    </RecruiterDashboardLayout>
  );
};

export default ProjectsPage;