import Link from 'next/link';
import { PublicPage } from '@/components/PublicPage';
import { Button } from '@/components/ui/button';
import { useVisitorT } from '@/components/platform/visitor';

export default function NotFoundPage() {
  const { t } = useVisitorT();
  return (
    <PublicPage title={t('Page not found')} description={t('The address may be wrong, or the page may have been removed.')}>
      <Button asChild><Link href="/">{t('Go to the start page')}</Link></Button>
    </PublicPage>
  );
}

// Draws its own menu, also when it replaces a page that has the side menu.
NotFoundPage.bare = true;
