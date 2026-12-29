// pages/profile/edit.tsx

import { GetServerSidePropsContext } from "next";
import { createPagesServerClient } from "@supabase/auth-helpers-nextjs";
import { useRouter } from "next/router";
import { useEffect } from "react";

import { useToast } from "@/components/ui/use-toast";
import { EditProfileForm } from "@/components/EditProfileForm";
import { PageHeader } from '@/components/PageHeader';
import { Profile } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface EditProfilePageProps {
  profile: Profile;
}

export default function EditProfilePage({ profile }: EditProfilePageProps) {
  const { t, state } = useVisitorT();
  const router = useRouter();
  const { toast } = useToast();

  // Show toast when GitHub connection succeeds
  useEffect(() => {
    if (state === 'loading') return;
    const { gh_connected, gh_disconnected, error } = router.query;
    let toastOptions: Parameters<typeof toast>[0] | null = null;
    let queryToRemove: string | null = null;

    if (gh_connected === "1") {
      toastOptions = {
        title: t('GitHub account connected!'),
        description: t('Your GitHub account has been successfully linked.'),
      };
      queryToRemove = 'gh_connected';
    } else if (gh_disconnected === "1") {
      toastOptions = {
        title: t('GitHub account disconnected'),
        description: t('Your GitHub account has been successfully unlinked.'),
      };
      queryToRemove = 'gh_disconnected';
    } else if (error === "gh_connection_failed" || error === "gh_disconnect_failed") {
      const isConnect = error === "gh_connection_failed";
      toastOptions = {
        title: isConnect ? t('GitHub was not connected') : t('GitHub was not disconnected'),
        description: t('Please try again.'),
        variant: "destructive",
      };
      queryToRemove = 'error';
    }

    if (toastOptions && queryToRemove) {
      toast(toastOptions);
      const { pathname, query } = router;
      delete query[queryToRemove];
      router.replace({ pathname, query }, undefined, { shallow: true });
    }
  }, [router, toast, state, t]);

  return (
    <main className="page max-w-3xl">
      <PageHeader title={t('Edit profile')} back={{ href: '/profile', label: t('Profile') }} />
      <EditProfileForm profile={profile} />
    </main>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const supabase = createPagesServerClient(ctx);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return {
      redirect: { destination: "/auth", permanent: false },
    };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(`
      *,
      experiences:experiences(*),
      education:education(*),
      skills:skills(id, name),
      interests
    `)
    .eq("id", user.id)
    .single();

  if (error) console.error('Error fetching profile for edit page:', error);

  if (!profile) {
    return { notFound: true };
  }

  return {
    props: {
      profile,
    },
  };
}
