import Link from 'next/link';
import { FolderKanban, Search, SlidersHorizontal, ArrowRight } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';

const shortcuts = [
  {
    href: '/recruiter/scoring',
    icon: SlidersHorizontal,
    title: 'Scoring Models',
    text: 'Create a scoring model for each role: describe the job, review the draft, activate it.',
  },
  {
    href: '/recruiter/search',
    icon: Search,
    title: 'Candidate Search',
    text: 'Find candidates and sort them by the role fit of your active model.',
  },
  {
    href: '/recruiter/projects',
    icon: FolderKanban,
    title: 'Projects',
    text: 'Each project is a role. Its scoring model lives under Scoring Models.',
  },
];

const DashboardPage = () => {
  return (
    <RecruiterDashboardLayout>
      <h1 className="text-2xl font-bold">Welcome to your Recruiter Dashboard</h1>
      <p className="text-muted-foreground">Manage your candidates, roles and how each role is scored.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shortcuts.map((s) => (
          <Link key={s.href} href={s.href} className="group">
            <Card className="h-full transition-colors group-hover:border-primary">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <s.icon className="h-4 w-4" />
                  {s.title}
                  <ArrowRight className="ml-auto h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
                </CardTitle>
                <CardDescription>{s.text}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </RecruiterDashboardLayout>
  );
};

export default DashboardPage;
