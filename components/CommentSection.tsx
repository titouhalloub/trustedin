import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useUser } from '@supabase/auth-helpers-react';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { rich, useVisitorT } from '@/components/platform/visitor';

interface Comment {
  id: string;
  content: string;
  created_at: string;
  author: { username: string; full_name?: string | null; avatar_url: string | null } | null;
}

/** Comments of a Papo. Anyone can read them; writing needs an account. */
export const CommentSection = ({ papoId }: { papoId: string }) => {
  const { t, dateTime } = useVisitorT();
  const user = useUser();
  const router = useRouter();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [newComment, setNewComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadComments = useCallback(async () => {
    const response = await fetch(`/api/papo/${papoId}/comments`).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    if (data) setComments(data);
    else setError(t('The comments could not be loaded.'));
  }, [papoId]);

  useEffect(() => { loadComments(); }, [loadComments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSending(true);
    setError('');
    const response = await fetch(`/api/papo/${papoId}/comment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: newComment }),
    }).catch(() => null);
    setSending(false);
    if (!response?.ok) return setError(t('Your comment was not saved. Please try again.'));
    setNewComment('');
    await loadComments();
  };

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">{t('Comments')}</h2>
      {comments?.length === 0 && <p className="text-sm text-muted-foreground">{t('No comments yet.')}</p>}
      <ul className="space-y-4">
        {comments?.map((comment) => {
          const name = comment.author?.full_name || comment.author?.username || t('Member');
          return (
            <li key={comment.id} className="flex items-start gap-3">
              <UserAvatar name={name} src={comment.author?.avatar_url} className="h-8 w-8" />
              <div className="min-w-0 text-sm">
                <p><span className="font-medium">{name}</span> <span className="text-xs text-muted-foreground">{dateTime(comment.created_at)}</span></p>
                <p dir="auto" className="mt-0.5 whitespace-pre-wrap break-words">{comment.content}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
      {user ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          <Label htmlFor="papo-comment">{t('Add a comment')}</Label>
          <Textarea id="papo-comment" rows={3} value={newComment} onChange={(e) => setNewComment(e.target.value)} />
          <Button type="submit" size="sm" disabled={sending || !newComment.trim()}>{sending ? t('Sending…') : t('Comment')}</Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{rich(t('{link} to write a comment.'), { link: <Link href={`/auth?redirect=${encodeURIComponent(router.asPath)}`} className="text-link hover:underline">{t('Sign in')}</Link> })}</p>
      )}
    </div>
  );
};
