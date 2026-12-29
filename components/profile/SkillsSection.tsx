import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skill } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface SkillsSectionProps {
  skills?: Skill[];
}

export const SkillsSection = ({ skills }: SkillsSectionProps) => {
  const { t } = useVisitorT();
  if (!skills || skills.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Skills')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {skills.map(skill => <div key={skill.id} className="rounded-full bg-muted px-3 py-1 text-[13px]">{skill.name}</div>)}
        </div>
      </CardContent>
    </Card>
  );
};