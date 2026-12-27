import Head from 'next/head';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useToast } from '@/components/ui/use-toast';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';

import { ProfileFeed } from '@/components/ProfileFeed';
import { TrustReportCard } from '@/components/TrustReportCard';
import { ProfileSuggestions } from '@/components/ProfileSuggestions';
import PartnerCredentialsCard from '@/components/PartnerCredentialsCard';
import { ProfileHeader } from '@/components/ProfileHeader';
import { ConnectNoteDialog } from '@/components/ConnectNoteDialog';
import { EndorsementsCard } from '@/components/EndorsementsCard';
import { ProfileLinksCard } from '@/components/ProfileLinksCard';
import { Button } from '@/components/ui/button';
import { ReportDialog } from '@/components/ReportDialog';
import { Ban, Flag, UserPlus, Clock, UserCheck, UserX, MessageSquare, Check, Plus, MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Profile, Post, Follow, Connection } from '@/lib/types';
import { fetchPosts, fetchSuggestions } from '@/lib/feed';
import { useIsWide } from '@/hooks/useIsWide';

interface PublicProfilePageProps {
  credits: number;
  viewedProfile: Profile;
  posts: Post[];
  hasMore: boolean;
  initialFollow: Follow | null;
  initialConnection: Connection | null;
  suggestions: any[];
}

/** The key starts the page afresh for each member, so nothing from the last profile is carried over. */
export default function PublicProfilePage(props: PublicProfilePageProps) {
  return <MemberProfile key={props.viewedProfile.id} {...props} />;
}

function MemberProfile({ credits, viewedProfile, posts, hasMore, initialFollow, initialConnection, suggestions }: PublicProfilePageProps) {
  const [follow, setFollow] = useState(initialFollow);
  const [connection, setConnection] = useState(initialConnection);
  const [loading, setLoading] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const supabase = useSupabaseClient();
  const user = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const isWide = useIsWide();

  // Take over newer state after a refresh of the same profile.
  useEffect(() => { setFollow(initialFollow); setConnection(initialConnection); }, [initialFollow, initialConnection]);

  if (!user) return <p role="status" className="page text-sm text-muted-foreground">Loading…</p>;

  const handleFollow = async (isFollowing: boolean) => {
    if (!supabase) return;
    setLoading(true);
    let result;
    if (isFollowing) {
      result = await supabase.from('follows').delete().eq('id', follow!.id);
    } else {
      result = await supabase
        .from('follows')
        .insert({ follower_id: user.id, following_id: viewedProfile.id })
        .select()
        .limit(1);
    }
    
    if (result.error) {
      toast({ title: "That did not work", description: result.error.message, variant: "destructive" });
    } else if (result.data && result.data.length > 0) {
      setFollow(result.data[0]);
      toast({ title: `You now follow ${viewedProfile.full_name}` });
    } else {
      setFollow(null);
      toast({ title: `You no longer follow ${viewedProfile.full_name}` });
    }
    setLoading(false);
    router.replace(router.asPath); // Refresh counts
  };

  const handleConnect = () => setNoteOpen(true);

  const sendConnect = async (note: string) => {
    if (!supabase) return;
    setNoteOpen(false);
    setLoading(true);
    const { data, error } = await supabase
      .from('connections')
      .upsert({ requester_id: user.id, addressee_id: viewedProfile.id, status: 'pending', note: note || null }, { onConflict: 'requester_id, addressee_id' })
      .select()
      .limit(1);

    if (error) {
      toast({ title: "That did not work", description: error.message, variant: "destructive" });
    } else if (data && data.length > 0) {
      setConnection(data[0]);
      toast({ title: "Request sent" });
    } else {
      toast({ title: "You already sent a request" });
    }
    setLoading(false);
  };

  const handleAccept = async () => {
    if (!connection || !supabase) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('connections')
      .update({ status: 'accepted' })
      .eq('id', connection.id)
      .select()
      .limit(1);

    if (error) {
      toast({ title: "That did not work", description: error.message, variant: "destructive" });
    } else if (data && data.length > 0) {
      setConnection(data[0]);
      toast({ title: "Connected", description: `You are now connected with ${viewedProfile.full_name}.` });
    }
    setLoading(false);
    router.replace(router.asPath); // Refresh counts
  };

  const handleRemoveOrWithdraw = async () => {
    if (!connection || !supabase) return;
    setLoading(true);
    const { error } = await supabase.from('connections').delete().eq('id', connection.id);
    if (error) {
      toast({ title: "That did not work", description: error.message, variant: "destructive" });
    } else {
      setConnection(null);
      toast({ title: connection.status === "accepted" ? "Connection removed" : "Request withdrawn" });
    }
    setLoading(false);
    router.replace(router.asPath); // Refresh counts
  };

  const handleBlock = async () => {
    if (!window.confirm(`Block ${viewedProfile.full_name}? You will no longer be connected, and neither of you can contact the other. They are not told.`)) return;
    setLoading(true);
    const response = await fetch('/api/safety/block', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: viewedProfile.id }),
    }).catch(() => null);
    setLoading(false);
    if (!response?.ok) {
      const answer = await response?.json().catch(() => null);
      return void toast({ title: 'Not blocked', description: answer?.error || 'Please try again.', variant: 'destructive' });
    }
    toast({ title: `${viewedProfile.full_name} is blocked`, description: 'You can undo this in Settings, under Account and data.' });
    router.push('/network');
  };

  const handleMessage = async () => {
    setLoading(true);
    if (!supabase) {
      toast({ title: "That did not work", description: "Supabase client not available.", variant: "destructive" });
      setLoading(false);
      return;
    }

    // Phase 1: Spend credit
    try {
      const creditResponse = await fetch('/api/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'spend_outreach', target_user_id: viewedProfile.id }),
      });

      if (!creditResponse.ok) {
        const { error } = await creditResponse.json().catch(() => ({ error: null }));
        const failure: any = new Error(error || 'Failed to spend credit.');
        failure.status = creditResponse.status;
        throw failure;
      }
    } catch (error: any) {
      // Only a real "not enough credits" answer should say so; anything else is a different problem.
      const outOfCredits = error?.status === 403;
      toast({
        title: outOfCredits ? "You have no credits left" : "Could not start the conversation",
        description: outOfCredits ? "Please upgrade your plan to send more messages." : (error?.message || "Please try again."),
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    // Phase 2: Create conversation
    try {
      const { data, error } = await supabase
        .rpc('get_or_create_conversation', { other_user_id: viewedProfile.id })
        .single();

      if (error) throw error;
      if (!data) throw new Error("Could not get or create conversation.");

      // Open the full messages page on this conversation (not the small floating window).
      router.push(`/messages?conversationId=${(data as { id: number | string }).id}`);
    } catch (error: any) {
      toast({ title: "Error starting conversation", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const connected = connection?.status === 'accepted';
  const hasCredits = credits > 0;
  const isFollowing = !!follow;
  const connectAction = !connection
    ? { label: 'Connect', icon: UserPlus, run: handleConnect }
    : connection.status === 'pending' && connection.requester_id !== user.id
      ? { label: 'Accept request', icon: UserCheck, run: handleAccept }
      : connection.status === 'pending'
        ? { label: 'Withdraw request', icon: Clock, run: handleRemoveOrWithdraw }
        : null;
  const cards = (
    <>
      <TrustReportCard userId={viewedProfile.id} />
      <PartnerCredentialsCard profileId={viewedProfile.id} />
      <EndorsementsCard profileId={viewedProfile.id} viewerId={user.id} canEndorse={connected} name={viewedProfile.full_name} />
      <ProfileLinksCard profileId={viewedProfile.id} />
    </>
  );

  return (
    <>
      <Head><title>{`${viewedProfile.full_name || 'Member'} · Trustedin`}</title></Head>
      <ConnectNoteDialog open={noteOpen} onOpenChange={setNoteOpen} name={viewedProfile.full_name} loading={loading} onSend={sendConnect} />
      <ReportDialog target={reporting ? { type: 'profile', id: viewedProfile.id, label: viewedProfile.full_name } : null} onClose={() => setReporting(false)} />

      <main className="page grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <ProfileHeader
            profile={viewedProfile}
            actions={<>
              {connected && <Button onClick={handleMessage} disabled={loading || !hasCredits} title={hasCredits ? undefined : 'You have no credits left'}><MessageSquare className="me-2 h-4 w-4" />Message</Button>}
              {connectAction && <Button variant={connectAction.icon === Clock ? 'outline' : 'default'} onClick={connectAction.run} disabled={loading}><connectAction.icon className="me-2 h-4 w-4" />{connectAction.label}</Button>}
              <Button variant="outline" aria-pressed={isFollowing} onClick={() => handleFollow(isFollowing)} disabled={loading}>{isFollowing ? <Check className="me-2 h-4 w-4" /> : <Plus className="me-2 h-4 w-4" />}{isFollowing ? 'Following' : 'Follow'}</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="icon" variant="outline" aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {connected && <DropdownMenuItem disabled={loading} onSelect={handleRemoveOrWithdraw}><UserX className="me-2 h-4 w-4" />Remove connection</DropdownMenuItem>}
                  <DropdownMenuItem onSelect={() => setReporting(true)}><Flag className="me-2 h-4 w-4" />Report</DropdownMenuItem>
                  <DropdownMenuItem disabled={loading} onSelect={handleBlock}><Ban className="me-2 h-4 w-4" />Block</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>}
          />
          {isWide === false && cards}
          <section aria-labelledby="posts" className="space-y-4">
            <h2 id="posts" className="text-xl font-semibold tracking-[-0.4px]">Posts</h2>
            <ProfileFeed key={viewedProfile.id} posts={posts} hasMore={hasMore} authorId={viewedProfile.id} />
          </section>
        </div>
        <aside aria-label="Trust and suggestions" className="hidden space-y-6 lg:block">
          {isWide && cards}
          <ProfileSuggestions suggestions={suggestions} />
        </aside>
      </main>
    </>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  // This route also catches every unknown one-word address, so anything that is not a member id is "not found".
  const id = String(ctx.params?.id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { notFound: true };

  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: `/auth?redirect=/${id}`, permanent: false } };
  if (id === user.id) return { redirect: { destination: '/profile', permanent: false } };

  const count = { count: 'exact' as const, head: true };
  const [{ data: me }, { data: viewedProfile }, followers, following, connections, page, { data: connection }, { data: follow }, suggestions] = await Promise.all([
    supabase.from('profiles').select('credits').eq('id', user.id).single(),
    supabase.from('profiles').select('*').eq('id', id).single(),
    supabase.from('follows').select('*', count).eq('following_id', id),
    supabase.from('follows').select('*', count).eq('follower_id', id),
    supabase.from('connections').select('*', count).or(`requester_id.eq.${id},addressee_id.eq.${id}`).eq('status', 'accepted'),
    fetchPosts(supabase, user.id, { authorId: id }),
    supabase.from('connections').select('*').or(`and(requester_id.eq.${user.id},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${user.id})`).limit(1).maybeSingle(),
    supabase.from('follows').select('*').eq('follower_id', user.id).eq('following_id', id).limit(1).maybeSingle(),
    fetchSuggestions(supabase, user.id),
  ]);
  if (!viewedProfile || !me) return { notFound: true };

  // The visitor's browser gets these fields, so leave out what is only for the member.
  for (const key of ['credits', 'role', 'email', 'phone']) delete viewedProfile[key];

  return {
    props: {
      credits: me.credits ?? 0,
      viewedProfile: { ...viewedProfile, followers_count: followers.count || 0, following_count: following.count || 0, connections_count: connections.count || 0 },
      posts: page.posts,
      hasMore: page.hasMore,
      initialFollow: follow || null,
      initialConnection: connection || null,
      suggestions: suggestions.filter((person) => person.id !== id),
    },
  };
};
