// components/papo/PapoDetailHeader.tsx
import Link from 'next/link';
import { getInitials } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Papo } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

type Props = { papo: Papo };

export function PapoDetailHeader({ papo }: Props) {
  const { t, date } = useVisitorT();
  const headline = papo.metadata?.headline || papo.title || t('Untitled Papo');
  const description = papo.metadata?.description || '';
  const tags = papo.metadata?.tags || [];
  const authorUsername = papo.author?.username || 'unknown';

  return (
    <header className="mb-6">
      <div className="flex items-center gap-3 mb-4">
        <Link href={`/${papo.author?.id || papo.user_id}`}>
          <Avatar className="h-10 w-10 hover:opacity-80 transition-opacity">
            <AvatarImage src={papo.author?.avatar_url || undefined} />
            <AvatarFallback>{getInitials(papo.author?.full_name || 'U')}</AvatarFallback>
          </Avatar>
        </Link>
        <div className="flex-1 min-w-0">
          <Link href={`/${papo.author?.id || papo.user_id}`} className="font-medium text-sm hover:underline">
            {papo.author?.full_name || t('User')}
          </Link>
          <p className="text-xs text-muted-foreground">
            <bdi>@{authorUsername}</bdi> · {date(papo.created_at)}
          </p>
        </div>
        <Badge variant="secondary">
          {papo.engine === 'v0' ? t('AI App') : papo.engine === 'heyputer' ? t('App') : t('Papo')}
        </Badge>
      </div>
      <h1 className="page-title mb-2">{headline}</h1>
      {description && <p className="text-muted-foreground mb-3">{description}</p>}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => <span key={tag} className="text-sm text-muted-foreground">#{tag}</span>)}
        </div>
      )}
    </header>
  );
}
