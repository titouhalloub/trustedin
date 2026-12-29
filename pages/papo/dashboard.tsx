import { Rows } from '@/components/motion';
import { EmptyState, PageHeader } from '@/components/PageHeader';
import { useState, useEffect } from 'react';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/router';
interface Papo {
  slug: string | null;
  id: string;
  title: string | null;
  engagement_metrics: {
    views?: number;
    likes?: number;
    comments?: number;
  } | null;
  profiles: {
    username: string;
  } | null;
}
import { useToast } from '@/components/ui/use-toast';
import { useVisitorT } from '@/components/platform/visitor';

const PapoDashboardPage = () => {
  const { t } = useVisitorT();
  const supabase = useSupabaseClient();
  const user = useUser(); // Use the hook to get the user
  const [papos, setPapos] = useState<Papo[]>([]);
  const [loading, setLoading] = useState(true);

  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    const fetchPapos = async () => {
      if (user) {
        setLoading(true);
        try {
          const { data, error } = await supabase
            .from('papo')
            .select(`
              id, 
              title, 
              engagement_metrics,
              slug,
              profiles!inner ( username )
            `)
            .eq('user_id', user.id);

          if (error) throw error;
          // The 'data' is correctly typed now because the query is inside the 'if (user)' block
          // and we are using the more specific select.
          // We cast to unknown first to satisfy TypeScript's strict checking.
          setPapos(data as unknown as Papo[]);
        } catch (error) {
          console.error('Error fetching papos:', error);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };
    
    fetchPapos();
  }, [supabase, user]);

  const handleDelete = async (papoId: string) => {
    if (!window.confirm(t('Are you sure you want to delete this Papo?'))) {
      return;
    }

    try {
      const { data: deleted, error } = await supabase.from('papo').delete().eq('id', papoId).select('id');
      if (error) throw error;
      if (!deleted?.length) throw new Error('This Papo was not deleted. Please reload the page and try again.');

      toast({
        title: t('Papo deleted'),
        description: t('It is no longer visible to anyone.'),
      });
      // Refresh the list after deletion
      setPapos(papos.filter(p => p.id !== papoId));
    } catch (error: any) {
      toast({
        title: t('The Papo was not deleted'),
        description: t(error.message),
        variant: 'destructive',
      });
    }
  };

  if (loading && !papos.length) {
    return <div>{t('Loading…')}</div>;
  }

  return (
    <main className="page">
      <PageHeader title={t('My Papos')} back={{ href: '/papo', label: t('Papos') }} actions={<Button asChild><Link href="/papo/new">{t('New Papo')}</Link></Button>} />
      {loading ? <p role="status" className="text-sm text-muted-foreground">{t('Loading…')}</p> : papos.length === 0 ? <EmptyState title={t('You have no Papos yet')} /> : (
        <Rows className="divide-y rounded-md bg-card shadow-card">
          {papos.map((papo) => (
            <li key={papo.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <Link href={`/papo/${papo.profiles?.username}/${papo.slug}`} className="block truncate text-sm font-medium hover:underline">{papo.title}</Link>
                <p className="text-[13px] text-muted-foreground">{t('{views} views · {likes} likes · {comments} comments', { views: papo.engagement_metrics?.views || 0, likes: papo.engagement_metrics?.likes || 0, comments: papo.engagement_metrics?.comments || 0 })}</p>
              </div>
              <Button asChild variant="outline" size="sm"><Link href={`/papo/edit/${papo.id}`}>{t('Edit')}</Link></Button>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(papo.id)}>{t('Delete')}</Button>
            </li>
          ))}
        </Rows>
      )}
    </main>
  );
};

export default PapoDashboardPage;
