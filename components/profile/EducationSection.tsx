import { Rows } from '@/components/motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Education } from '@/lib/types';
import RequestVerificationButton from '@/components/profile/RequestVerificationButton';


interface EducationSectionProps {
  education?: Education[];
}

export const EducationSection = ({ education }: EducationSectionProps) => {
  if (!education || education.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Education</CardTitle>
      </CardHeader>
      <CardContent>
        <Rows className="divide-y">
          {[...education].sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()).map((edu: Education) => (
            <li key={edu.id} className="py-4 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium">{edu.school}</p>
                <p className="text-sm">{edu.degree}{edu.field_of_study ? `, ${edu.field_of_study}` : ''}</p>
                <p className="text-[13px] text-muted-foreground">
                  {new Date(edu.start_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })} – {edu.end_date ? new Date(edu.end_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Present'}
                </p>
                <div className="mt-2">
                  <RequestVerificationButton relatedEntityId={edu.id} />
                </div>
              </div>
            </li>
          ))}
        </Rows>
      </CardContent>
    </Card>
  );
};