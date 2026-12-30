import { PlatformPage, useT } from '@/components/platform/kit';
import { GetServerSideProps, NextPage } from 'next';
import Link from 'next/link';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { useCallback, useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, ShieldCheck } from 'lucide-react';

type Incoming = {
  id: string; created_at: string; candidate_id: string; candidate_name: string | null; candidate_username: string | null;
  claim_type: string; claim_title: string | null; claim_org: string | null; claim_details: string | null;
};

const VerificationInbox = () => {
  const { t } = useT();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [items, setItems] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('my_incoming_verification_requests');
    if (error) toast({ variant: 'destructive', title: t('Could not load requests'), description: error.message });
    setItems((data as Incoming[]) || []);
    setLoading(false);
  }, [supabase, toast]);

  useEffect(() => { load(); }, [load]);

  const respond = async (id: string, decision: 'approve' | 'decline') => {
    setBusy(id);
    const { data, error } = await supabase.rpc('respond_member_verification', { p_request: id, p_decision: decision, p_comment: comments[id] || null });
    setBusy(null);
    if (error) { toast({ variant: 'destructive', title: t('Could not save your answer'), description: error.message }); return; }
    const r = data as { decision: string; credit?: number };
    toast(decision === 'approve'
      ? { title: t('Verification confirmed'), description: r.credit ? t('Credits earned: {n}', { n: r.credit }) : t('Thank you for vouching.') }
      : { title: t('Request declined'), description: r.credit ? t('Credits earned: {n}', { n: r.credit }) : undefined });
    setItems((cur) => cur.filter((x) => x.id !== id));
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;

  return (
    <Card>
      <CardContent className="divide-y pt-1 sm:pt-1">
        {items.length === 0 && <p className="py-8 text-center text-muted-foreground">{t('No pending requests.')}</p>}
        {items.map((it) => (
          <div key={it.id} className="space-y-3 py-5">
            <p className="text-sm text-muted-foreground">
              <Link href={`/${it.candidate_id}`} className="font-medium text-link hover:underline">{it.candidate_name || it.candidate_username || t('A member')}</Link> {t('asks you to verify:')}
            </p>
            <div>
              <p className="font-semibold">{it.claim_title || it.claim_type}</p>
              {it.claim_org && <p>{it.claim_org}</p>}
              {it.claim_details && <p className="text-sm text-muted-foreground"><bdi dir={/^\d/.test(it.claim_details) ? 'ltr' : 'auto'}>{it.claim_details}</bdi></p>}
            </div>
            <Input aria-label={t('Note')} placeholder={t('Optional note (e.g. how you know them)')} maxLength={500}
              value={comments[it.id] || ''} onChange={(e) => setComments((c) => ({ ...c, [it.id]: e.target.value }))} />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button disabled={busy === it.id} onClick={() => respond(it.id, 'approve')}>
                {busy === it.id ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="me-2 h-4 w-4" />} {t('I confirm this')}
              </Button>
              <Button variant="outline" disabled={busy === it.id} onClick={() => respond(it.id, 'decline')}>{t('I can’t confirm this')}</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

const VerificationInboxPage: NextPage = () => { const { t } = useT(); return (
  <PlatformPage title={t('Requests to confirm')} description={t('Members ask you to vouch for a job or degree. Confirm only what you can really check.')} back={{ href: '/settings', label: t('Settings') }} actions={<Button asChild variant="outline"><Link href="/settings/my-requests">{t('Requests I sent')}</Link></Button>}>
    <VerificationInbox />
  </PlatformPage>
); };

export const getServerSideProps: GetServerSideProps = async (context) => {
  const supabase = createPagesServerClient(context);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };
  return { props: {} };
};

export default VerificationInboxPage;
