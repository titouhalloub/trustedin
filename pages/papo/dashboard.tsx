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

const PapoDashboardPage = () => {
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
    if (!window.confirm('Are you sure you want to delete this Papo?')) {
      return;
    }

    try {
      const { data: deleted, error } = await supabase.from('papo').delete().eq('id', papoId).select('id');
      if (error) throw error;
      if (!deleted?.length) throw new Error('This Papo was not deleted. Please reload the page and try again.');

      toast({
        title: 'Papo deleted',
        description: 'It is no longer visible to anyone.',
      });
      // Refresh the list after deletion
      setPapos(papos.filter(p => p.id !== papoId));
    } catch (error: any) {
      toast({
        title: 'The Papo was not deleted',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  if (loading && !papos.length) {
    return <div>Loading…</div>;
  }

  return (
    <main className="page">
      <PageHeader title="My Papos" back={{ href: '/papo', label: 'Papos' }} actions={<Button asChild><Link href="/papo/new">New Papo</Link></Button>} />
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading…</p> : papos.length === 0 ? <EmptyState title="You have no Papos yet" /> : (
        <Rows className="divide-y rounded-md bg-card shadow-card">
          {papos.map((papo) => (
            <li key={papo.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <Link href={`/papo/${papo.profiles?.username}/${papo.slug}`} className="block truncate text-sm font-medium hover:underline">{papo.title}</Link>
                <p className="text-[13px] text-muted-foreground">{papo.engagement_metrics?.views || 0} views · {papo.engagement_metrics?.likes || 0} likes · {papo.engagement_metrics?.comments || 0} comments</p>
              </div>
              <Button asChild variant="outline" size="sm"><Link href={`/papo/edit/${papo.id}`}>Edit</Link></Button>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(papo.id)}>Delete</Button>
            </li>
          ))}
        </Rows>
      )}
    </main>
  );
};

export default PapoDashboardPage;
