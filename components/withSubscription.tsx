import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Loader2 } from 'lucide-react';
import { useT } from '@/components/platform/kit';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

const withSubscription = <P extends object>(WrappedComponent: React.ComponentType<P>) => {
  const WithSubscriptionComponent = (props: P) => {
    const router = useRouter(); const { t } = useT();
    const { isActive, loading } = useSubscriptionStatus();
    const blocked = !loading && !isActive;

    useEffect(() => {
      if (blocked) router.replace('/subscriptions');
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blocked]);

    if (!isActive) {
      return <div role="status" aria-label={t('Loading')} className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
    }
    return <WrappedComponent {...props} />;
  };

  return WithSubscriptionComponent;
};

export default withSubscription;
