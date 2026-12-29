import { Rows } from '@/components/motion';
import { GetServerSidePropsContext } from 'next';
import Link from 'next/link';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { EmptyState, PageHeader } from '@/components/PageHeader';
import { UserAvatar } from '@/components/UserAvatar';
import { Card } from '@/components/ui/card';
import { useVisitorT } from '@/components/platform/visitor';

interface Person {
  id: string;
  full_name: string | null;
  headline: string | null;
  avatar_url: string | null;
}

interface Props {
  owner: { id: string; full_name: string | null };
  kind: 'followers' | 'following';
  people: Person[];
}

export default function PeoplePage({ owner, kind, people }: Props) {
  const { t } = useVisitorT();
  const title = kind === 'followers' ? t('Followers') : t('Following');
  return (
    <main className="page max-w-3xl">
      <PageHeader title={title} back={{ href: `/${owner.id}`, label: owner.full_name || t('Profile') }} />
      {people.length === 0 ? <EmptyState title={kind === 'followers' ? t('No followers yet') : t('Not following anyone yet')} /> : (
        <Card><Rows className="divide-y">{people.map((p) => (
          <li key={p.id}><Link href={`/${p.id}`} className="flex items-center gap-3 p-4 hover:bg-accent">
            <UserAvatar name={p.full_name} src={p.avatar_url} />
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.full_name || t('Member')}</span>{p.headline && <span dir="auto" className="block truncate text-[13px] text-muted-foreground rtl:text-right">{p.headline}</span>}</span>
          </Link></li>
        ))}</Rows></Card>
      )}
    </main>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };

  const id = String(ctx.params?.id);
  const kind = String(ctx.params?.kind);
  if (kind !== 'followers' && kind !== 'following') return { notFound: true };

  const { data: owner } = await supabase.from('profiles').select('id, full_name').eq('id', id).maybeSingle();
  if (!owner) return { notFound: true };

  // followers: rows where this person is followed; following: rows where this person follows.
  const column = kind === 'followers' ? 'follower_id' : 'following_id';
  const filter = kind === 'followers' ? 'following_id' : 'follower_id';
  const { data: rows } = await supabase.from('follows').select(column).eq(filter, id).limit(200);
  const ids = (rows || []).map((r: any) => r[column] as string);

  let people: Person[] = [];
  if (ids.length > 0) {
    const { data } = await supabase.from('profiles').select('id, full_name, headline, avatar_url').in('id', ids);
    people = (data as Person[]) || [];
  }

  return { props: { owner, kind, people } };
};
