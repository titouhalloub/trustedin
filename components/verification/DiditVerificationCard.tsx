import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { Loader2, Shield } from 'lucide-react';

export default function DiditVerificationCard() {
  const { t } = useT();
  const [diditLoading, setDiditLoading] = useState(false);

  const handleVerification = async () => {
    setDiditLoading(true);
    try {
      const res = await fetch('/api/verifications/didit-session', { method: 'POST' });
      const data = await res.json();

      if (!res.ok || !data.session_url) {
        throw new Error(data.error || 'Please try again.');
      }

      // Redirect user to Didit-hosted verification page
      window.location.assign(data.session_url);
    } catch (error: any) {
      console.error('Didit session error:', error.message);
      alert(`${t('The identity check could not start.')} ${t(error.message)}`);
      setDiditLoading(false);
    }
  };

  return (
    <Card className="border-primary ring-2 ring-primary">
      <CardHeader>
        <CardTitle>{t('Verify with Didit (Recommended)')}</CardTitle>
        <CardDescription>
          {t('Our partner Didit checks your document automatically.')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={handleVerification} disabled={diditLoading} className="w-full">
          {diditLoading ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Shield className="h-4 w-4 me-2" />}
          {t('Start the automatic check')}
        </Button>
      </CardContent>
    </Card>
  );
}
