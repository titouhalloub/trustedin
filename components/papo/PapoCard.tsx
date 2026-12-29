import { useToast } from '@/components/ui/use-toast';
import { useState } from 'react';
import Link from 'next/link';
import { Heart, MessageCircle, Eye, Share2 } from 'lucide-react';
import type { Papo } from '@/lib/types';
import { getInitials, cn } from '@/lib/utils';
import { Pop } from '@/components/motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useVisitorT } from '@/components/platform/visitor';

type Props = {
  papo: Papo;
  variant?: 'default' | 'compact';
  liked?: boolean;
  currentUserId?: string | null;
};

export function PapoCard({ papo, variant = 'default', liked: initialLiked = false, currentUserId = null }: Props) {
  const { t, date } = useVisitorT();
  const preview = papo.preview_image_url || papo.thumbnail_url;
  const proxyPreview = !preview && papo.engine === 'v0' && papo.external_project_id
    ? `/api/papo/screenshot/${papo.external_project_id}`
    : null;
  const finalPreview = preview || proxyPreview;
  const [imgFailed, setImgFailed] = useState(false);
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(papo.likes ?? 0);
  const { toast } = useToast();
  const [likePending, setLikePending] = useState(false);
  const showPreview = finalPreview && !imgFailed;

  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault(); // prevent Link navigation if button is inside a Link
    e.stopPropagation();
    if (!currentUserId) return;
    if (likePending) return;

    setLikePending(true);
    const prevLiked = liked;
    const prevCount = likeCount;

    // Optimistic
    setLiked(!liked);
    setLikeCount(liked ? Math.max(0, likeCount - 1) : likeCount + 1);

    try {
      const res = await fetch(`/api/papo/${papo.id}/like`, { method: 'POST' });
      if (!res.ok) throw new Error('Like failed');
      const data = await res.json();
      setLiked(data.liked);
      setLikeCount(data.likes ?? 0);
    } catch (err) {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      console.error(err);
    } finally {
      setLikePending(false);
    }
  };
  const handleShare = async () => {
    const url = window.location.origin + href;
    try {
      if (navigator.share) await navigator.share({ title: headline, url });
      else { await navigator.clipboard.writeText(url); toast({ title: t('Link copied') }); }
    } catch { /* the member closed the share window */ }
  };
  const headline = papo.metadata?.headline || papo.title || t('Untitled Papo');
  const description = papo.metadata?.description || '';
  const tags = papo.metadata?.tags || [];
  const comments = papo.engagement_metrics?.comments ?? 0;
  const views = papo.engagement_metrics?.views ?? 0;
  const authorUsername = papo.author?.username || 'unknown';
  const href = `/papo/${authorUsername}/${papo.slug || papo.id}`;

  if (variant === 'compact') {
    return (
      <Link href={href} className="block w-64 flex-shrink-0 group">
        <div className="overflow-hidden rounded-md bg-card shadow-card">
          <div className="aspect-[4/3] bg-muted relative">
            {showPreview ? (
              <img src={finalPreview} alt={headline} className="w-full h-full object-cover" onError={() => setImgFailed(true)} />
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">{t('No preview')}</div>
            )}
          </div>
          <div className="p-3">
            <p className="font-semibold text-sm line-clamp-2 group-hover:underline">{headline}</p>
            <p className="text-xs text-muted-foreground mt-1"><bdi>@{authorUsername}</bdi></p>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <article className="overflow-hidden rounded-md bg-card shadow-card">
      <div className="flex items-center gap-3 p-4">
        <Avatar className="h-10 w-10">
          <AvatarImage src={papo.author?.avatar_url || undefined} />
          <AvatarFallback>{getInitials(papo.author?.full_name || 'U')}</AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{papo.author?.full_name || t('User')}</p>
          <p className="text-xs text-muted-foreground truncate">
            <bdi>@{authorUsername}</bdi> · {date(papo.created_at)}
          </p>
        </div>
        <Badge variant="secondary" className="text-xs">
          {papo.engine === 'v0' ? t('AI App') : papo.engine === 'heyputer' ? t('App') : t('Papo')}
        </Badge>
      </div>
      <Link href={href} className="block">
        <div className="aspect-[16/9] bg-muted relative">
          {showPreview ? (
            <img src={finalPreview} alt={headline} className="w-full h-full object-cover" onError={() => setImgFailed(true)} />
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">{t('No preview available')}</div>
          )}
        </div>
      </Link>
      <div className="p-4">
        <Link href={href}>
          <h3 className="font-semibold text-lg line-clamp-2 hover:underline">{headline}</h3>
        </Link>
        {description && (
          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{description}</p>
        )}
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {tags.slice(0, 5).map((tag) => (
              <span key={tag} className="text-xs text-muted-foreground">#{tag}</span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-4 mt-4 text-sm text-muted-foreground">
          <button
            type="button"
            onClick={handleLike}
            disabled={likePending || !currentUserId}
            className={cn(
              'flex items-center gap-1 transition-colors hover:text-red-500 disabled:cursor-default disabled:hover:text-muted-foreground',
              liked && 'text-red-500'
            )}
            aria-label={liked ? t('Unlike') : t('Like')}
          >
            <Pop on={liked}><Heart className={cn('h-4 w-4', liked && 'fill-current')} /></Pop>
            {likeCount}
          </button>
          <Link href={href} className="flex items-center gap-1 hover:text-foreground">
            <MessageCircle className="h-4 w-4" /> {comments}
          </Link>
          <span className="flex items-center gap-1"><Eye className="h-4 w-4" /> {views}</span>
          <button type="button" onClick={handleShare} className="ms-auto flex items-center gap-1 hover:text-foreground">
            <Share2 className="h-4 w-4" /> {t('Share')}
          </button>
        </div>
      </div>
    </article>
  );
}
