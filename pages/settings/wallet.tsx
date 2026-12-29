import { PlatformPage, useT } from '@/components/platform/kit';
import { GetServerSideProps, NextPage } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { User } from '@supabase/supabase-js';
import { useEffect, useState, useCallback } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Wallet, TrendingUp, TrendingDown } from 'lucide-react';

interface CreditTransaction {
  id: number;
  created_at: string;
  amount: number;
  reason: string;
}

interface CreditHistoryResponse {
  current_balance: number;
  history: CreditTransaction[];
}

/** Reasons without a name of their own are shown as they are stored. */
const creditReason = (reason: string, label: (value: string) => string) => {
  const name = label(`credit_${reason}`);
  return name === `credit_${reason}` ? reason.replace(/_/g, ' ') : name;
};

const WalletPage: NextPage<{ user: User }> = () => {
  const { t, label, date } = useT();
  const supabase = useSupabaseClient();
  const [creditData, setCreditData] = useState<CreditHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCreditHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const res = await fetch("/api/credits/history", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed: ${res.status}`);
      }
      const data: CreditHistoryResponse = await res.json();
      setCreditData(data);
    } catch (err: any) {
      setError(err.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchCreditHistory();
  }, [fetchCreditHistory]);

  if (loading) {
    return <div className="flex justify-center items-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return <div className="text-destructive text-center py-20">{t('Your credits could not be loaded.')} {t(error)}</div>;
  }

  return (
    <PlatformPage title={t('Credits')} description={t('You spend credits on messages to people you are not connected with, and on live app Papos.')}>
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <p className="text-4xl font-semibold tabular-nums tracking-[-0.04em]">{creditData?.current_balance ?? 0}</p>
          <p className="text-muted-foreground">{t('credits available')}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t('History')}</CardTitle></CardHeader>
        <CardContent>
          {creditData?.history && creditData.history.length > 0 ? (
            <Table>
              <TableHeader><TableRow><TableHead>{t('Date')}</TableHead><TableHead>{t('Reason')}</TableHead><TableHead className="text-end">{t('Amount')}</TableHead></TableRow></TableHeader>
              <TableBody>
                {creditData.history.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell>{date(tx.created_at)}</TableCell>
                    <TableCell>{creditReason(tx.reason, label)}</TableCell>
                    <TableCell className={`text-end font-medium ${tx.amount > 0 ? 'text-success' : 'text-destructive'}`}>
                      <div className="flex items-center justify-end gap-1">
                        {tx.amount > 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                        {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-10">{t('No transactions yet.')}</p>
          )}
        </CardContent>
      </Card>
    </PlatformPage>
  );
};

export const getServerSideProps: GetServerSideProps = async (context) => {
  const supabase = createPagesServerClient(context);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };
  return { props: { user } };
};

export default WalletPage;