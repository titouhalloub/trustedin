import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { GetServerSidePropsContext } from 'next';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';
import { useToast } from '@/components/ui/use-toast';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

import { Button } from '@/components/ui/button';
import { ProfileFeed } from '@/components/ProfileFeed';
import { TrustReportCard } from '@/components/TrustReportCard';
import { ProfileSuggestions } from '@/components/ProfileSuggestions';
import PartnerCredentialsCard from '@/components/PartnerCredentialsCard';
import { CreatePostCard } from '@/components/CreatePostCard';
import { ProfileHeader } from '@/components/ProfileHeader';
import { PlansCard } from '@/components/PlansCard';
import { TrustBreakdownCard } from '@/components/TrustBreakdownCard';
import { EndorsementsCard } from '@/components/EndorsementsCard';
import { ProfileLinksCard } from '@/components/ProfileLinksCard';
import ExperienceSection from '@/components/profile/ExperienceSection';
import { EducationSection } from '@/components/profile/EducationSection';
import { SkillsSection } from '@/components/profile/SkillsSection';
import { Profile, Post, Experience } from '@/lib/types';
import { transformRawPost } from '@/lib/utils';
import { useIsWide } from '@/hooks/useIsWide';
import { fetchPosts, fetchSuggestions } from '@/lib/feed';
import ImageCropModal from '@/components/ImageCropModal';
import { useVisitorT } from '@/components/platform/visitor';


interface ProfilePageProps {
  profile: Profile;
  posts: Post[];
  hasMore: boolean;
  suggestions: any[];
}

export default function ProfilePage({ profile: initialProfile, posts: initialPosts, hasMore, suggestions }: ProfilePageProps) {
  const { t } = useVisitorT();
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [posts, setPosts] = useState(initialPosts);
  const [editingImage, setEditingImage] = useState<{ src: string; type: 'avatar' | 'banner' } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const user = useUser();
  const { isActive: isRecruiter } = useSubscriptionStatus(user?.id); // Using the hook
  const supabase = useSupabaseClient();
  const { toast } = useToast();

  useEffect(() => {
    if (router.query.gh_connected === '1') {
      toast({ title: t('GitHub account connected!'), description: t('Your GitHub account has been successfully linked.') });
      const { pathname, query } = router;
      delete query.gh_connected;
      router.replace({ pathname, query }, undefined, { shallow: true });
    }
  }, [router, toast]);

  const isWide = useIsWide();

  if (!supabase || !user) return <p role="status" className="page text-sm text-muted-foreground">{t('Loading…')}</p>;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'banner') => {
    if (e.target.files?.length) {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' && setEditingImage({ src: reader.result, type });
      reader.readAsDataURL(e.target.files[0]);
    }
    e.target.value = '';
  };

  const handleImageSave = async (blob: Blob) => {
    if (!editingImage) return;
    const fileType = editingImage.type;
    const dbColumn = fileType === 'avatar' ? 'avatar_url' : 'banner_url';
    const storageFolder = fileType === 'avatar' ? 'avatars' : 'banners';
    const fileName = `${user.id}/${Date.now()}`;

    try {
      const { data: uploadData, error: uploadError } = await supabase.storage.from(storageFolder).upload(fileName, blob, { cacheControl: '3600', upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from(storageFolder).getPublicUrl(uploadData.path);
      const newUrl = urlData.publicUrl;
      const { error: saveError } = await supabase.from('profiles').update({ [dbColumn]: newUrl }).eq('id', user.id);
      if (saveError) throw saveError;
      setProfile(prev => ({ ...prev!, [dbColumn]: newUrl }));
    } catch (error) {
      console.error(`Error updating ${fileType}:`, error);
      toast({ variant: 'destructive', title: t('Your picture was not saved'), description: t('Please try again.') });
    } finally {
      setEditingImage(null);
    }
  };

  const addPost = (post: any) => setPosts((list) => [transformRawPost({ ...post, author: profile }, user.id) as Post, ...list]);

  const cards = (
    <>
      <TrustReportCard userId={profile.id} own />
      <PartnerCredentialsCard profileId={profile.id} />
      <TrustBreakdownCard userId={profile.id} />
      <EndorsementsCard profileId={profile.id} viewerId={profile.id} />
      <ProfileLinksCard profileId={profile.id} isOwner />
    </>
  );
  const canVerify = profile.verification_level !== 'verified' && profile.verification_level !== 'pending';

  return (
    <>
      <Head><title>{t('Your profile · Trustedin')}</title></Head>
      <input type="file" ref={bannerInputRef} onChange={(e) => handleFileSelect(e, 'banner')} className="hidden" accept="image/png, image/jpeg, image/webp" />
      <input type="file" ref={avatarInputRef} onChange={(e) => handleFileSelect(e, 'avatar')} className="hidden" accept="image/png, image/jpeg, image/webp" />

      <main className="page grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <ProfileHeader
            profile={profile}
            isOwnProfile
            onEditAvatar={() => avatarInputRef.current?.click()}
            onEditBanner={() => bannerInputRef.current?.click()}
            actions={<>
              {canVerify && <Button asChild variant="outline"><Link href="/settings/verification">{t('Confirm identity')}</Link></Button>}
              <Button asChild><Link href="/profile/edit">{t('Edit profile')}</Link></Button>
            </>}
          />
          <PlansCard credits={profile.credits} isSubscribed={isRecruiter} />
          {isWide === false && cards}
          <ExperienceSection userId={profile.id} />
          <EducationSection education={profile.education} />
          <SkillsSection skills={profile.skills} />
          <section aria-labelledby="posts" className="space-y-4">
            <h2 id="posts" className="text-xl font-semibold tracking-[-0.4px]">{t('Posts')}</h2>
            <CreatePostCard profile={profile} onPost={addPost} />
            <ProfileFeed posts={posts} hasMore={hasMore} authorId={profile.id} emptyText={t('You have not posted anything yet.')} />
          </section>
        </div>
        <aside aria-label={t('Trust and suggestions')} className="hidden space-y-6 lg:block">
          {isWide && cards}
          <ProfileSuggestions suggestions={suggestions} />
        </aside>
      </main>

      {editingImage && (
        <ImageCropModal
          imageSrc={editingImage.src}
          aspectRatio={editingImage.type === 'banner' ? 16 / 5 : 1}
          onSave={handleImageSave}
          onClose={() => setEditingImage(null)}
        />
      )}
    </>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };

  const count = { count: 'exact' as const, head: true };
  const [{ data: profile }, followers, following, connections, page, suggestions] = await Promise.all([
    supabase.from('profiles').select('*, experiences:experiences(*), education:education(*), skills:skills(id, name), interests').eq('id', user.id).single(),
    supabase.from('follows').select('*', count).eq('following_id', user.id),
    supabase.from('follows').select('*', count).eq('follower_id', user.id),
    supabase.from('connections').select('*', count).or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`).eq('status', 'accepted'),
    fetchPosts(supabase, user.id, { authorId: user.id }),
    fetchSuggestions(supabase, user.id),
  ]);
  if (!profile) return { notFound: true };

  const current = profile.experiences?.find((exp: Experience) => exp.is_current);
  return {
    props: {
      profile: {
        ...profile,
        followers_count: followers.count || 0,
        following_count: following.count || 0,
        connections_count: connections.count || 0,
        headline: profile.headline || (current ? `${current.title} at ${current.company}` : null),
        skills: profile.skills || [],
        interests: profile.interests || [],
      },
      posts: page.posts,
      hasMore: page.hasMore,
      suggestions,
    },
  };
};
