import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2 } from 'lucide-react';
import { EmptyState } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { useVisitorT } from '@/components/platform/visitor';

const CHECK_MS = 5000;

/** Shown until a live app is built. The owner's visit also saves the finished app, or returns the credits if it failed. */
export function PapoBuilding({ papoId, isOwner }: { papoId: string; isOwner: boolean }) {
  const { t } = useVisitorT();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner || failure) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const response = await fetch(`/api/papo/status/${papoId}`).catch(() => null);
      const answer = response?.ok ? await response.json().catch(() => null) : null;
      if (stopped) return;
      if (answer?.status === 'failed') return setFailure(answer.message || 'The app could not be built.');
      if (answer?.status === 'ready') await router.replace(router.asPath);
      if (!stopped) timer = setTimeout(check, CHECK_MS);
    };
    check();
    return () => { stopped = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [papoId, isOwner, failure]);

  if (failure) return <EmptyState title={t('This app could not be built')} action={<Button asChild><Link href="/papo/new">{t('Try again')}</Link></Button>}>{failure}</EmptyState>;
  return (
    <div role="status" className="flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-16 text-center">
      <Loader2 aria-hidden className="h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
      <p className="text-sm font-medium">{t('This app is being built')}</p>
      <p className="text-sm text-muted-foreground">{isOwner ? t('It usually takes about a minute. You can leave this page and come back.') : t('Please come back in a few minutes.')}</p>
    </div>
  );
}
