import { Button } from '@/components/ui/button';

interface Props { loading: boolean; failed: boolean; empty: boolean; hasOlder: boolean; loadingOlder: boolean; onLoadOlder: () => void }

export function MessageHistoryStatus({ loading, failed, empty, hasOlder, loadingOlder, onLoadOlder }: Props) {
  if (hasOlder) {
    return (
      <div className="flex justify-center pb-2">
        <Button type="button" variant="outline" size="sm" disabled={loadingOlder} onClick={onLoadOlder}>{loadingOlder ? 'Loading…' : 'Show older messages'}</Button>
      </div>
    );
  }
  if (!empty) return null;
  const text = loading ? 'Loading messages…' : failed ? 'The messages could not be loaded. Trying again.' : 'No messages yet. Say hello.';
  return <p className="py-6 text-center text-sm text-muted-foreground">{text}</p>;
}
