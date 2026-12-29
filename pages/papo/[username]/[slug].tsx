import { useState } from 'react';
import { ReportDialog } from '@/components/ReportDialog';
import { GetServerSideProps, NextPage } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { ParsedUrlQuery } from 'querystring';
import Head from 'next/head';
import Image from 'next/image';
import PapoPageRenderer from '@/components/PapoPageRenderer';
import { Layout } from '@/components/Layout';
import { PublicNavbar } from '@/components/PublicNavbar';
import { CommentSection } from '@/components/CommentSection';
import { PapoIframeFrame } from '@/components/papo/PapoIframeFrame';
import { PapoBuilding } from '@/components/papo/PapoBuilding';
import { PapoDetailHeader } from '@/components/papo/PapoDetailHeader';
import { PapoEngagementBar } from '@/components/papo/PapoEngagementBar';
import type { Papo } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface PapoPageProps {
  papo: Papo;
  liked: boolean;
  currentUserId: string | null;
}

const PapoPage: NextPage<PapoPageProps> = ({ papo, liked, currentUserId }) => {
  const { t } = useVisitorT();
  const [reporting, setReporting] = useState(false);
  const isHybrid = Boolean(papo.external_url);

  return (
    <>
    {!currentUserId && <PublicNavbar />}
    <Layout>
      <Head><title>{t('{title} · Trustedin', { title: papo.title || t('Papo') })}</title></Head>
      <div className="mx-auto max-w-4xl">
        <article>
          {!isHybrid && papo.engine === 'v0' ? (
            <>
              <PapoDetailHeader papo={papo} />
              <PapoBuilding papoId={papo.id} isOwner={currentUserId === papo.user_id} />
            </>
          ) : isHybrid ? (
            <>
              <PapoDetailHeader papo={papo} />
              <PapoIframeFrame src={papo.external_url!} title={papo.title || t('Papo')} />
              <PapoEngagementBar papo={papo} liked={liked} currentUserId={currentUserId} />
              <section className="mt-8">
                <CommentSection papoId={papo.id} />
              </section>
            </>
          ) : (
            <LegacyPapoContent papo={papo} />
          )}
        </article>
        {currentUserId && currentUserId !== papo.user_id && (
          <button type="button" className="mt-6 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setReporting(true)}>{t('Report this Papo')}</button>
        )}
        <ReportDialog target={reporting ? { type: 'papo', id: papo.id, label: papo.title || t('this Papo') } : null} onClose={() => setReporting(false)} />
      </div>
    </Layout>
    </>
  );
};

function LegacyPapoContent({ papo }: { papo: Papo }) {
  const { t } = useVisitorT();
  const rawContent = papo.edited_content || papo.ai_generated_content || t('This Papo has no content.');

  let content;
  if (typeof rawContent === 'string') {
    try {
      content = JSON.parse(rawContent);
    } catch (error) {
      console.error('Failed to parse content:', error);
      content = { layout: [{ type: 'fallback', data: { text: rawContent } }] };
    }
  } else {
    content = rawContent;
  }

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground md:text-4xl lg:text-5xl">
        {papo.title}
      </h1>
      {papo.thumbnail_url && (
        <div className="relative h-80 w-full my-8 rounded-lg overflow-hidden shadow-card">
          <Image
            src={papo.thumbnail_url}
            alt={papo.title || t('Papo thumbnail')}
            fill
            unoptimized
            style={{ objectFit: 'cover' }}
            priority
          />
        </div>
      )}
      <div className="mt-6 prose prose-lg dark:prose-invert max-w-none">
        <PapoPageRenderer content={content} />
      </div>
    </>
  );
}

interface PapoPageParams extends ParsedUrlQuery {
  username: string;
  slug: string;
}

export const getServerSideProps: GetServerSideProps<PapoPageProps, PapoPageParams> = async (context) => {
  const { username, slug } = context.params!;
  const supabase = createPagesServerClient(context);

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .single();

  if (profileError || !profile) {
    console.error(`Profile not found for username '${username}':`, profileError?.message);
    return { notFound: true };
  }

  const { data: papo, error: papoError } = await supabase
    .from('papo')
    .select(`
      id, user_id, slug, title, prompt_used,
      ai_generated_content, edited_content, thumbnail_url,
      preview_image_url, engagement_metrics, likes,
      metadata, engine, external_url, external_project_id,
      visibility, last_synced_at, created_at,
      author:profiles!papo_user_id_fkey(id, username, full_name, avatar_url)
    `)
    .eq('slug', slug)
    .eq('user_id', profile.id)
    .single();

  if (papoError || !papo) {
    console.error(
      `Papo not found for slug '${slug}' and username '${username}':`,
      papoError?.message
    );
    return { notFound: true };
  }

  // Get current user (may be null if unauthenticated)
  const { data: { user } } = await supabase.auth.getUser();

  // Check if the current user has liked this papo
  let liked = false;
  if (user && papo.id) {
    const { data: likeRow } = await supabase
      .from('papo_likes')
      .select('id')
      .eq('papo_id', papo.id)
      .eq('user_id', user.id)
      .maybeSingle();
    liked = !!likeRow;
  }

  // Increment view count (fire-and-forget style but awaited for correctness)
  try {
    await supabase.rpc('increment_papo_views', { papo_id: papo.id });
  } catch (viewErr) {
    console.error('View increment failed:', viewErr);
  }

  return {
    props: {
      papo: papo as unknown as Papo,
      liked,
      currentUserId: user?.id ?? null,
    },
  };
};

export default PapoPage;