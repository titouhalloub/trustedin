// pages/settings/verification/callback.tsx
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Layout from '@/components/Layout';
import { useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle2, XCircle, Clock, Loader2 } from 'lucide-react';

type Status = 'Not Started' | 'In Progress' | 'In Review' | 'Approved' | 'Declined' |
              'Resubmitted' | 'Awaiting User' | 'Abandoned' | 'Expired' | 'Kyc Expired';

export default function VerificationCallbackPage() {
  const { t, lang, dir } = useT();
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    const s = (router.query.status as string) || null;
    const sid = (router.query.verificationSessionId as string) || null;
    setStatus(s as Status | null);
    setSessionId(sid);
  }, [router.isReady, router.query]);

  const { icon, title, description, variant } = getStatusDisplay(status, t);

  return (
    <Layout>
      <div lang={lang} dir={dir} className={`mx-auto max-w-xl py-8 ${dir === 'rtl' ? 'font-arabic' : ''}`}>
        <Card>
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">{icon}</div>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sessionId && (
              <p className="text-xs text-muted-foreground text-center break-all">
                {t('Session: {id}', { id: sessionId })}
              </p>
            )}
            <div className="flex gap-2 justify-center">
              <Link href="/settings/verification">
                <Button variant={variant}>{t('Back to identity check')}</Button>
              </Link>
              <Link href="/feed">
                <Button variant="outline">{t('Go to feed')}</Button>
              </Link>
            </div>
            <p className="text-xs text-muted-foreground text-center pt-2">
              {t('The result can take a moment to appear. Reload the identity page in about 30 seconds.')}
            </p>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

function getStatusDisplay(status: Status | null, t: (key: string) => string) {
  if (!status) {
    return {
      icon: <Loader2 className="h-12 w-12 text-muted-foreground animate-spin" />,
      title: t('Loading…'),
      description: t('Please wait while we fetch your verification status.'),
      variant: 'default' as const,
    };
  }
  if (status === 'Approved') {
    return {
      icon: <CheckCircle2 className="h-12 w-12 text-success" />,
      title: t('Your identity is confirmed'),
      description: t('Your profile now shows the check mark.'),
      variant: 'default' as const,
    };
  }
  if (status === 'Declined' || status === 'Expired' || status === 'Kyc Expired' || status === 'Abandoned') {
    return {
      icon: <XCircle className="h-12 w-12 text-destructive" />,
      title: t('We could not confirm your identity'),
      description: t('You can try again from the identity check page.'),
      variant: 'default' as const,
    };
  }
  // Pending states
  return {
    icon: <Clock className="h-12 w-12 text-amber-500" />,
    title: t('The check is in progress'),
    description: t('We will tell you when it is finished.'),
    variant: 'outline' as const,
  };
}
