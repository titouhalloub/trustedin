import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { CreatePostCard } from '@/components/CreatePostCard';
import { Enter } from '@/components/motion';
import { Header } from '@/components/Header';
import { ProfileFeed } from '@/components/ProfileFeed';
import { ProfileSuggestions } from '@/components/ProfileSuggestions';
import { PapoCard } from '@/components/papo/PapoCard';
import { fetchPosts, fetchSuggestions } from '@/lib/feed';
import { transformRawPost } from '@/lib/utils';
import type { Papo, Post, Profile } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface FeedPageProps {
  profile: Profile;
  posts: Post[];
  hasMore: boolean;
  suggestions: any[];
  latestPapos: Papo[];
  likedPapos: string[];
}

export default function FeedPage({ profile, posts: initialPosts, hasMore, suggestions, latestPapos, likedPapos }: FeedPageProps) {
  const { t } = useVisitorT();
  const [posts, setPosts] = useState(initialPosts);
  const addPost = (post: any) => setPosts((list) => [transformRawPost({ ...post, author: profile }, profile.id) as Post, ...list]);

  return (
    <>
      <Head><title>{t('Home · Trustedin')}</title></Head>
      <main className="page grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto w-full min-w-0 max-w-2xl space-y-4">
          <h1 className="sr-only">{t('Home')}</h1>
          <CreatePostCard profile={profile} onPost={addPost} />
          {latestPapos.length > 0 && (
            <section aria-labelledby="papos">
              <div className="mb-2 flex items-center justify-between"><h2 id="papos" className="text-sm font-medium">{t('Latest Papos')}</h2><Link href="/papo" className="text-sm text-link hover:underline">{t('View all')}</Link></div>
              <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 pt-1">
                {latestPapos.map((papo, index) => <Enter key={papo.id} index={index}><PapoCard papo={papo} variant="compact" liked={likedPapos.includes(papo.id)} currentUserId={profile.id} /></Enter>)}
              </div>
            </section>
          )}
          <ProfileFeed posts={posts} hasMore={hasMore} emptyText={t('No posts yet. Share the first one, or follow people to see what they write.')} />
        </div>
        <aside aria-label={t('Your summary and suggestions')} className="sticky top-20 hidden space-y-6 xl:block">
          <Header profile={profile} />
          <ProfileSuggestions suggestions={suggestions} />
        </aside>
      </main>
    </>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };

  const [{ data: profile }, page, suggestions, { data: papos }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    fetchPosts(supabase, user.id),
    fetchSuggestions(supabase, user.id),
    supabase.from('papo').select(`
      id, user_id, slug, title, thumbnail_url, preview_image_url, engagement_metrics, likes,
      metadata, engine, external_url, external_project_id, visibility, created_at,
      author:profiles!papo_user_id_fkey(id, username, full_name, avatar_url)
    `).eq('visibility', 'public').order('created_at', { ascending: false }).limit(10),
  ]);
  if (!profile) return { notFound: true };

  const latestPapos = (papos || []) as unknown as Papo[];
  let likedPapos: string[] = [];
  if (latestPapos.length) {
    const { data } = await supabase.from('papo_likes').select('papo_id').eq('user_id', user.id).in('papo_id', latestPapos.map((p) => p.id));
    likedPapos = (data || []).map((row) => row.papo_id);
  }
  return { props: { profile, posts: page.posts, hasMore: page.hasMore, suggestions, latestPapos, likedPapos } };
};
