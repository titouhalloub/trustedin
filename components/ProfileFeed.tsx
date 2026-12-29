import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { Flag, Heart, MessageCircle, MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import { ReportDialog } from '@/components/ReportDialog';
import { Fold, Pop, Rows, Stack } from '@/components/motion';
import { UserAvatar } from '@/components/UserAvatar';
import { VerifiedMark } from '@/components/VerifiedMark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { fetchPosts } from '@/lib/feed';
import { cn } from '@/lib/utils';
import type { Post } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface ProfileFeedProps {
  posts: Post[];
  /** True when there are older posts than the ones given. */
  hasMore?: boolean;
  /** Show only this member's posts. */
  authorId?: string;
  emptyText?: string;
}

/** A list of posts. Likes, comments, edits and older pages are handled here, without reloading the page. */
export function ProfileFeed({ posts: initialPosts, hasMore: initialHasMore = false, authorId, emptyText }: ProfileFeedProps) {
  const { t } = useVisitorT();
  const user = useUser();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reported, setReported] = useState<number | null>(null);

  // Posts written on the page above are added on top. Known ones are left alone: they may have been liked, edited or deleted here.
  const known = useRef(new Set(initialPosts.map((p) => p.id)));
  useEffect(() => {
    const added = initialPosts.filter((p) => !known.current.has(p.id));
    if (!added.length) return;
    added.forEach((p) => known.current.add(p.id));
    setPosts((current) => [...added, ...current.filter((p) => !added.some((a) => a.id === p.id))]);
  }, [initialPosts]);

  const change = (id: number, update: (post: Post) => Post) => setPosts((list) => list.map((p) => (p.id === id ? update(p) : p)));
  const failed = (description = 'Please try again.') => { toast({ variant: 'destructive', title: t('That did not work'), description }); };

  const loadMore = async () => {
    if (!user || !posts.length) return;
    setLoadingMore(true);
    const page = await fetchPosts(supabase, user.id, { before: posts[posts.length - 1].created_at, authorId });
    setLoadingMore(false);
    if (page.failed) return failed('Older posts could not be loaded.');
    setPosts((list) => [...list, ...page.posts.filter((p) => !list.some((known) => known.id === p.id))]);
    setHasMore(page.hasMore);
  };

  const toggleLike = async (post: Post) => {
    if (!user) return;
    const liked = post.user_has_liked;
    const set = (value: boolean) => change(post.id, (p) => (p.user_has_liked === value ? p : { ...p, user_has_liked: value, likes: p.likes + (value ? 1 : -1) }));
    set(!liked);
    const { error } = liked
      ? await supabase.from('post_likes').delete().match({ post_id: post.id, user_id: user.id })
      : await supabase.from('post_likes').insert({ post_id: post.id, user_id: user.id });
    if (error) { set(!!liked); failed(); }
  };

  const share = async (post: Post) => {
    if (!user) return;
    const text = `${post.author?.full_name || 'A member'} on Trustedin: ${post.content}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast({ title: t('Copied'), description: t('The post text is ready to paste.') });
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') failed('Your browser did not allow sharing.');
      return;
    }
    const { error } = await supabase.from('post_shares').insert({ post_id: post.id, user_id: user.id });
    if (!error) change(post.id, (p) => ({ ...p, shares: p.shares + 1 }));
  };

  const addComment = async (post: Post, content: string): Promise<boolean> => {
    if (!user) return false;
    const { data, error } = await supabase.from('post_comments').insert({ post_id: post.id, user_id: user.id, content })
      .select('id, content, created_at, profiles!post_comments_user_id_fkey(username, avatar_url)').single();
    if (error) { failed('Your comment was not saved.'); return false; }
    change(post.id, (p) => ({ ...p, comments: p.comments + 1, post_comments: [...p.post_comments, data as any] }));
    return true;
  };

  const saveEdit = async (post: Post, content: string): Promise<boolean> => {
    const { data, error } = await supabase.from('posts').update({ content }).match({ id: post.id, author_id: user?.id }).select('id');
    if (error || !data?.length) { failed('Your change was not saved.'); return false; }
    change(post.id, (p) => ({ ...p, content }));
    return true;
  };

  const remove = async (post: Post) => {
    if (!window.confirm(t('Delete this post? This cannot be undone.'))) return;
    const { data, error } = await supabase.from('posts').delete().match({ id: post.id, author_id: user?.id }).select('id');
    if (error || !data?.length) return failed('The post was not deleted.');
    setPosts((list) => list.filter((p) => p.id !== post.id));
  };

  if (posts.length === 0) return <Card className="p-8 text-center text-sm text-muted-foreground">{emptyText || t('No posts yet.')}</Card>;

  return (
    <div className="space-y-4">
      <ReportDialog target={reported === null ? null : { type: 'post', id: reported, label: t('this post') }} onClose={() => setReported(null)} />
      <Stack>{posts.map((post) => (
        <PostCard key={post.id} post={post} own={user?.id === post.author_id} onLike={() => toggleLike(post)} onShare={() => share(post)}
          onComment={(text) => addComment(post, text)} onEdit={(text) => saveEdit(post, text)} onDelete={() => remove(post)} onReport={() => setReported(post.id)} />
      ))}</Stack>
      {hasMore && <div className="flex justify-center py-2"><Button variant="outline" onClick={loadMore} disabled={loadingMore}>{loadingMore ? t('Loading…') : t('Show older posts')}</Button></div>}
    </div>
  );
}

interface PostCardProps {
  post: Post; own: boolean;
  onLike: () => void; onShare: () => void; onDelete: () => void; onReport: () => void;
  onComment: (text: string) => Promise<boolean>; onEdit: (text: string) => Promise<boolean>;
}

function PostCard({ post, own, onLike, onShare, onComment, onEdit, onDelete, onReport }: PostCardProps) {
  const { t, ago } = useVisitorT();
  const [draft, setDraft] = useState<string | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const name = post.author?.full_name || t('Member');

  const run = async (action: () => Promise<boolean>, done: () => void) => {
    setBusy(true);
    if (await action()) done();
    setBusy(false);
  };
  const action = 'h-9 gap-1.5 px-2.5 text-muted-foreground tabular-nums';

  return (
    <Card>
      <article aria-label={t('Post by {name}', { name })}>
        <header className="flex items-start gap-3 p-4 pb-3 sm:px-5">
          <UserAvatar name={name} src={post.author?.avatar_url} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5"><Link href={`/${post.author_id}`} className="truncate text-sm font-semibold hover:underline">{name}</Link><VerifiedMark level={post.author?.verification_level} /></p>
            <p className="truncate text-[13px] text-muted-foreground">{post.author?.username && <><bdi>@{post.author.username}</bdi> · </>}<time dateTime={post.created_at} suppressHydrationWarning>{ago(post.created_at)}</time></p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="-me-2 -mt-1" aria-label={t('More actions for this post')}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {own ? (
                <>
                  <DropdownMenuItem onSelect={() => setDraft(post.content)}><Pencil className="me-2 h-4 w-4" />{t('Edit')}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive"><Trash2 className="me-2 h-4 w-4" />{t('Delete')}</DropdownMenuItem>
                </>
              ) : <DropdownMenuItem onSelect={onReport}><Flag className="me-2 h-4 w-4" />{t('Report a problem')}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <div className="px-4 pb-3 sm:px-5">
          {draft === null ? <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-6">{post.content}</p> : (
            <div className="space-y-2">
              <Textarea aria-label={t('Edit your post')} dir="auto" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setDraft(null)}>{t('Cancel')}</Button>
                <Button size="sm" disabled={busy || !draft.trim()} onClick={() => run(() => onEdit(draft.trim()), () => setDraft(null))}>{t('Save')}</Button>
              </div>
            </div>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {post.media_urls?.map((url) => <img key={url} src={url} alt="" loading="lazy" className="mt-3 max-h-[560px] w-full rounded-md border object-contain" />)}
        </div>

        <footer className="flex items-center gap-1 border-t px-2 py-1 sm:px-3">
          <Button variant="ghost" className={cn(action, post.user_has_liked && 'text-destructive hover:text-destructive')} aria-pressed={!!post.user_has_liked} aria-label={t('Like, {likes}', { likes: post.likes })} onClick={onLike}><Pop on={!!post.user_has_liked}><Heart className="h-4 w-4" fill={post.user_has_liked ? 'currentColor' : 'none'} /></Pop>{post.likes}</Button>
          <Button variant="ghost" className={action} aria-expanded={showComments} aria-label={t('Comments, {comments}', { comments: post.comments })} onClick={() => setShowComments((v) => !v)}><MessageCircle className="h-4 w-4" />{post.comments}</Button>
          <Button variant="ghost" className={action} aria-label={t('Share, {shares}', { shares: post.shares })} onClick={onShare}><Share2 className="h-4 w-4" />{post.shares}</Button>
        </footer>

        <Fold open={showComments}>
          <section aria-label={t('Comments')} className="space-y-4 rounded-b-md border-t bg-background p-4 sm:px-5">
            {post.post_comments.length > 0 && (
              <Rows className="space-y-3">{post.post_comments.map((c) => (
                <li key={c.id} className="flex gap-2.5 text-sm">
                  <UserAvatar name={c.profiles?.username} src={c.profiles?.avatar_url} className="h-7 w-7" />
                  <div className="min-w-0"><span className="font-medium"><bdi>@{c.profiles?.username || 'member'}</bdi></span><p dir="auto" className="whitespace-pre-wrap break-words">{c.content}</p></div>
                </li>
              ))}</Rows>
            )}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) run(() => onComment(comment.trim()), () => setComment('')); }}>
              <Input aria-label={t('Write a comment')} dir="auto" placeholder={t('Write a comment')} value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} />
              <Button type="submit" disabled={busy || !comment.trim()}>{t('Send')}</Button>
            </form>
          </section>
        </Fold>
      </article>
    </Card>
  );
}
