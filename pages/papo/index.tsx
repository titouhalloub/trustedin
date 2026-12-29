import { EmptyState, PageHeader } from '@/components/PageHeader';
import { GetServerSideProps } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { PapoCard } from '@/components/papo/PapoCard';
import { Button } from '@/components/ui/button';
import type { Papo } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

type Props = {
  papos: Papo[];
  likedIds: string[];
  currentUserId: string | null;
};

export default function PapoFeedPage({ papos, likedIds, currentUserId }: Props) {
  const { t } = useVisitorT();
  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        <PageHeader title={t('Papos')} description={t('Pages and small apps made by members.')} actions={<><Button asChild variant="outline"><Link href="/papo/dashboard">{t('My Papos')}</Link></Button><Button asChild><Link href="/papo/new">{t('New Papo')}</Link></Button></>} />
        {papos.length === 0 ? (
          <EmptyState title={t('No Papos yet')}>{t('Make the first one from a short description.')}</EmptyState>
        ) : (
          <div className="space-y-6">
            {papos.map((p) => (
              <PapoCard
                key={p.id}
                papo={p}
                liked={likedIds.includes(p.id)}
                currentUserId={currentUserId}
              />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const supabase = createPagesServerClient(ctx);
  const { data: papos, error } = await supabase
    .from('papo')
    .select(`
      id, user_id, slug, title, prompt_used,
      ai_generated_content, edited_content, thumbnail_url,
      preview_image_url, engagement_metrics, likes,
      metadata, engine, external_url, external_project_id,
      visibility, last_synced_at, created_at,
      author:profiles!papo_user_id_fkey(id, username, full_name, avatar_url)
    `)
    .eq('visibility', 'public')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) console.error('Error loading papo feed:', error);

  // Batch-fetch which papos the current user has liked
  const { data: { user } } = await supabase.auth.getUser();
  let likedIds: string[] = [];
  if (user && papos && papos.length > 0) {
    const { data: likeRows } = await supabase
      .from('papo_likes')
      .select('papo_id')
      .eq('user_id', user.id)
      .in('papo_id', papos.map((p: any) => p.id));
    likedIds = (likeRows || []).map((r: any) => r.papo_id);
  }

  return {
    props: {
      papos: (papos || []) as unknown as Papo[],
      likedIds,
      currentUserId: user?.id ?? null,
    },
  };
};
