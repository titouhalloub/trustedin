import { Button } from '@/components/ui/button';
import { useVisitorT } from '@/components/platform/visitor';

interface Props { loading: boolean; failed: boolean; empty: boolean; hasOlder: boolean; loadingOlder: boolean; onLoadOlder: () => void }

export function MessageHistoryStatus({ loading, failed, empty, hasOlder, loadingOlder, onLoadOlder }: Props) {
  const { t } = useVisitorT();
  if (hasOlder) {
    return (
      <div className="flex justify-center pb-2">
        <Button type="button" variant="outline" size="sm" disabled={loadingOlder} onClick={onLoadOlder}>{loadingOlder ? t('Loading…') : t('Show older messages')}</Button>
      </div>
    );
  }
  if (!empty) return null;
  const text = loading ? t('Loading messages…') : failed ? t('The messages could not be loaded. Trying again.') : t('No messages yet. Say hello.');
  return <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>;
}
