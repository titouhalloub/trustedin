import { Rows } from '@/components/motion';
import { useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import RequestVerificationButton from '@/components/profile/RequestVerificationButton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';

interface Experience {
  id: string;
  title: string;
  company: string;
  start_date: string;
  end_date: string | null;
  description: string | null;
}

interface ExperienceSectionProps {
  userId: string;
}

export default function ExperienceSection({ userId }: ExperienceSectionProps) {
  const supabase = useSupabaseClient();
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchExperiences = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('experiences')
        .select('*')
        .eq('user_id', userId)
        .order('start_date', { ascending: false });

      if (error) {
        console.error('Error fetching experiences:', error);
      } else {
        setExperiences(data || []);
      }
      setLoading(false);
    };

    if (userId) fetchExperiences();
  }, [supabase, userId]);

  if (loading) {
    return <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Experience</CardTitle>
      </CardHeader>
      <CardContent>
        <Rows className="divide-y">
          {experiences.length > 0 ? experiences.map((exp) => (
            <li key={exp.id} className="py-4 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium">{exp.title}</p>
                <p className="text-sm">{exp.company}</p>
                <p className="text-[13px] text-muted-foreground">{new Date(exp.start_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })} – {exp.end_date ? new Date(exp.end_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Present'}</p>
                <div className="mt-2"><RequestVerificationButton relatedEntityId={exp.id} /></div>
              </div>
            </li>
          )) : <li className="text-sm text-muted-foreground">Add your work experience under Edit profile.</li>}
        </Rows>
      </CardContent>
    </Card>
  );
}