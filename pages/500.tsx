import { PublicPage } from '@/components/PublicPage';
import { Button } from '@/components/ui/button';

export default function ServerErrorPage() {
  return (
    <PublicPage title="Something went wrong" description="The problem is on our side. Please try again in a moment.">
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </PublicPage>
  );
}

// Draws its own menu, also when it replaces a page that has the side menu.
ServerErrorPage.bare = true;
