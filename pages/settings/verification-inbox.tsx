import { GetServerSideProps, NextPage } from 'next';
import Link from 'next/link';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { useCallback, useEffect, useState } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, ShieldCheck } from 'lucide-react';

type Incoming = {
  id: string; created_at: string; candidate_id: string; candidate_name: string | null; candidate_username: string | null;
  claim_type: string; claim_title: string | null; claim_org: string | null; claim_details: string | null;
};

const VerificationInbox = () => {
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [items, setItems] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('my_incoming_verification_requests');
    if (error) toast({ variant: 'destructive', title: 'Could not load requests', description: error.message });
    setItems((data as Incoming[]) || []);
    setLoading(false);
  }, [supabase, toast]);

  useEffect(() => { load(); }, [load]);

  const respond = async (id: string, decision: 'approve' | 'decline') => {
    setBusy(id);
    const { data, error } = await supabase.rpc('respond_member_verification', { p_request: id, p_decision: decision, p_comment: comments[id] || null });
    setBusy(null);
    if (error) { toast({ variant: 'destructive', title: 'Could not save your answer', description: error.message }); return; }
    const r = data as { decision: string; credit?: number };
    toast(decision === 'approve'
      ? { title: 'Verification confirmed', description: r.credit ? `You earned ${r.credit} credits.` : 'Thank you for vouching.' }
      : { title: 'Request declined' });
    setItems((cur) => cur.filter((x) => x.id !== id));
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Verification requests</CardTitle>
        <CardDescription>
          Members ask you to vouch for a job or degree. Confirm only what you can genuinely verify. Verified members earn more credits and carry more weight.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 && <p className="py-8 text-center text-muted-foreground">No pending requests.</p>}
        {items.map((it) => (
          <div key={it.id} className="space-y-3 rounded-lg border bg-white p-4">
            <p className="text-sm text-muted-foreground">
              <Link href={`/${it.candidate_id}`} className="font-medium text-blue-600 underline">{it.candidate_name || it.candidate_username || 'A member'}</Link> asks you to verify:
            </p>
            <div>
              <p className="font-semibold">{it.claim_title || it.claim_type}</p>
              {it.claim_org && <p>{it.claim_org}</p>}
              {it.claim_details && <p className="text-sm text-muted-foreground">{it.claim_details}</p>}
            </div>
            <Input placeholder="Optional note (e.g. how you know them)" maxLength={500}
              value={comments[it.id] || ''} onChange={(e) => setComments((c) => ({ ...c, [it.id]: e.target.value }))} />
            <div className="flex gap-2">
              <Button disabled={busy === it.id} onClick={() => respond(it.id, 'approve')}>
                {busy === it.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />} I confirm this
              </Button>
              <Button variant="outline" disabled={busy === it.id} onClick={() => respond(it.id, 'decline')}>I can't verify this</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

const VerificationInboxPage: NextPage = () => (
  <div className="min-h-screen bg-gray-50/50 p-4 sm:p-6 lg:p-8">
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex gap-4 text-sm"><Link href="/settings" className="text-blue-600 underline">← Settings</Link><Link href="/settings/my-requests" className="text-blue-600 underline">My sent requests</Link></div>
      <VerificationInbox />
    </div>
  </div>
);

export const getServerSideProps: GetServerSideProps = async (context) => {
  const supabase = createPagesServerClient(context);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/login', permanent: false } };
  return { props: {} };
};

export default VerificationInboxPage;
