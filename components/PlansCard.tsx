import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { rich, useVisitorT } from '@/components/platform/visitor';

interface PlansCardProps {
  credits?: number | null;
  /** True when the person has an active recruiter subscription. */
  isSubscribed?: boolean;
}

/** Sends the signed-in person to the plans page; shows what they have today. */
export function PlansCard({ credits, isSubscribed }: PlansCardProps) {
  const { t, num } = useVisitorT();
  return (
    <Card className="mt-4">
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-accent p-2 text-primary" aria-hidden="true">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-semibold leading-tight">
              {isSubscribed ? t('Your subscription') : t('Plans and credits')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isSubscribed
                ? t('Manage your plan and see what is included.')
                : t('Compare plans to message more people and unlock recruiter tools.')}
            </p>
            {typeof credits === 'number' && (
              <p className="mt-2 text-sm">
                {rich(t('Credits available: {n}'), { n: <span className="font-semibold">{num(credits)}</span> })}
              </p>
            )}
          </div>
        </div>
        <Button asChild className="w-full shrink-0 sm:w-auto">
          <Link href="/subscriptions">
            {isSubscribed ? t('Manage plan') : t('View plans')}
            <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default PlansCard;
