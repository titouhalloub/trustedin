import { PublicPage } from '@/components/PublicPage';
import { Button } from '@/components/ui/button';
import { useVisitorT } from '@/components/platform/visitor';

export default function ServerErrorPage() {
  const { t } = useVisitorT();
  return (
    <PublicPage title={t('Something went wrong')} description={t('The problem is on our side. Please try again in a moment.')}>
      <Button onClick={() => window.location.reload()}>{t('Try again')}</Button>
    </PublicPage>
  );
}

// Draws its own menu, also when it replaces a page that has the side menu.
ServerErrorPage.bare = true;
