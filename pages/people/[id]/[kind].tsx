import { GetServerSidePropsContext } from 'next';
import Link from 'next/link';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { ArrowLeft } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';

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
  const title = kind === 'followers' ? 'Followers' : 'Following';
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <Link href={`/${owner.id}`} className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {owner.full_name || 'Profile'}
      </Link>
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>
      {people.length === 0 ? (
        <p className="text-muted-foreground">{kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/${p.id}`} className="flex items-center gap-3 p-4 hover:bg-muted">
                <Avatar>
                  <AvatarImage src={p.avatar_url ?? undefined} alt={p.full_name ?? 'User'} />
                  <AvatarFallback>{getInitials(p.full_name || 'User')}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.full_name || 'User'}</p>
                  {p.headline && <p className="truncate text-sm text-muted-foreground">{p.headline}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const supabase = createPagesServerClient(ctx);
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { redirect: { destination: '/auth', permanent: false } };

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
