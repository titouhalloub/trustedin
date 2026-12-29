import { Rows } from '@/components/motion';
import { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { User } from '@supabase/supabase-js';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useSupabaseClient } from '@supabase/auth-helpers-react';

import { EmptyState, PageHeader } from '@/components/PageHeader';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MoreHorizontal, UserX } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/components/ui/use-toast';
import { useVisitorT } from '@/components/platform/visitor';

interface Profile {
  id: string;
  username: string;
  full_name: string;
  avatar_url?: string;
}

interface ConnectionWithProfile {
  id: number;
  status: 'pending' | 'accepted';
  requester: Profile;
  addressee: Profile;
  note?: string | null;
}

interface NetworkPageProps {
  user: User;
  initialReceivedRequests: ConnectionWithProfile[];
  initialSentRequests: ConnectionWithProfile[];
  initialConnections: ConnectionWithProfile[];
}

const ConnectionRow = ({ connection, type, onAction }: { connection: ConnectionWithProfile, type: 'received' | 'sent' | 'connection', onAction: () => void }) => {
  const { t } = useVisitorT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const router = useRouter();

  const profile = type === 'received' ? connection.requester : connection.addressee;

  const handleAccept = async () => {
    const { error } = await supabase.from('connections').update({ status: 'accepted' }).eq('id', connection.id);
    if (error) {
      toast({ title: t('That did not work'), description: t(error.message), variant: "destructive" });
    } else {
      toast({ title: t('Connected') });
      onAction();
    }
  };

  const handleDeclineOrRemove = async () => {
    const { error } = await supabase.from('connections').delete().eq('id', connection.id);
    if (error) {
      toast({ title: t('That did not work'), description: t(error.message), variant: "destructive" });
    } else {
      toast({ title: type === 'connection' ? t('Connection removed') : type === 'sent' ? t('Request withdrawn') : t('Request declined') });
      onAction();
    }
  };

  return (
    <li className="flex items-center gap-3 p-4">
      <UserAvatar name={profile.full_name} src={profile.avatar_url} />
      <div className="min-w-0 flex-1">
        <Link href={`/${profile.id}`} className="block truncate text-sm font-medium hover:underline">{profile.full_name || t('Member')}</Link>
        {profile.username && <p className="truncate text-[13px] text-muted-foreground"><bdi>@{profile.username}</bdi></p>}
        {type === 'received' && connection.note && <p dir="auto" className="mt-1 break-words text-sm">{connection.note}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        {type === 'received' && <><Button size="sm" onClick={handleAccept}>{t('Accept')}</Button><Button size="sm" variant="outline" onClick={handleDeclineOrRemove}>{t('Decline')}</Button></>}
        {type === 'sent' && <Button size="sm" variant="outline" onClick={handleDeclineOrRemove}>{t('Withdraw')}</Button>}
        {type === 'connection' && (
          <>
            <Button size="sm" variant="outline" onClick={() => router.push(`/${profile.id}`)}>{t('View profile')}</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t('More actions for {name}', { name: profile.full_name || t('this member') })}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end"><DropdownMenuItem onSelect={handleDeclineOrRemove} className="text-destructive focus:text-destructive"><UserX className="me-2 h-4 w-4" />{t('Remove connection')}</DropdownMenuItem></DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </li>
  );
};

export default function NetworkPage({ initialReceivedRequests, initialSentRequests, initialConnections }: NetworkPageProps) {
  const { t } = useVisitorT();
  const router = useRouter();
  const refreshData = () => router.replace(router.asPath);

  const lists = [
    { key: 'received', label: t('Received'), type: 'received' as const, items: initialReceivedRequests, empty: t('No requests waiting for you') },
    { key: 'connections', label: t('Connections'), type: 'connection' as const, items: initialConnections, empty: t('You have no connections yet') },
    { key: 'sent', label: t('Sent'), type: 'sent' as const, items: initialSentRequests, empty: t('You have no open requests') },
  ];
  const asked = String(router.query.tab);
  const first = lists.some((list) => list.key === asked) ? asked : initialReceivedRequests.length ? 'received' : 'connections';

  return (
    <main className="page max-w-4xl">
      <PageHeader title={t('Network')} description={t('People you are connected with, and open requests.')} />
      <Tabs defaultValue={first}>
        <TabsList>{lists.map((list) => <TabsTrigger key={list.key} value={list.key}>{list.label} <span className="ms-1.5 tabular-nums text-muted-foreground">{list.items.length}</span></TabsTrigger>)}</TabsList>
        {lists.map((list) => (
          <TabsContent key={list.key} value={list.key} className="mt-6">
            {list.items.length ? <Card><Rows className="divide-y">{list.items.map((item) => <ConnectionRow key={item.id} connection={item} type={list.type} onAction={refreshData} />)}</Rows></Card> : <EmptyState title={list.empty} />}
          </TabsContent>
        ))}
      </Tabs>
    </main>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { redirect: { destination: '/auth', permanent: false } };
  }

  const currentUserId = user.id;
  const profileFields = 'id, username, full_name, avatar_url';

  const fetchConnections = async (status: 'pending' | 'accepted', direction: 'received' | 'sent' | 'all') => {
    let query = supabase.from('connections').select(`id, status, note, requester:requester_id(${profileFields}), addressee:addressee_id(${profileFields})`).eq('status', status);

    if (direction === 'received') {
      query = query.eq('addressee_id', currentUserId);
    } else if (direction === 'sent') {
      query = query.eq('requester_id', currentUserId);
    } else {
      query = query.or(`requester_id.eq.${currentUserId},addressee_id.eq.${currentUserId}`);
    }

    const { data, error } = await query;
    if (error) console.error(`Error fetching ${direction} ${status}:`, error);
    return data || [];
  };

  const [receivedRequests, sentRequests, connections] = await Promise.all([
    fetchConnections('pending', 'received'),
    fetchConnections('pending', 'sent'),
    fetchConnections('accepted', 'all'),
  ]);

  // Filter out the current user from the list of connections
  const filteredConnections = connections.map(c => ({
    ...c,
    addressee: (c.requester as any).id === currentUserId ? c.addressee : c.requester,
  }));

  return {
    props: {
      user,
      initialReceivedRequests: receivedRequests,
      initialSentRequests: sentRequests,
      initialConnections: filteredConnections,
    },
  };
};