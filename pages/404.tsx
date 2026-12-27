import Link from 'next/link';
import { PublicPage } from '@/components/PublicPage';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <PublicPage title="Page not found" description="The address may be wrong, or the page may have been removed.">
      <Button asChild><Link href="/">Go to the start page</Link></Button>
    </PublicPage>
  );
}
