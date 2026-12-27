import { UserAvatar } from '@/components/UserAvatar';
import { PageHeader } from '@/components/PageHeader';
import { GetServerSideProps, NextPage } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { User } from '@supabase/supabase-js';
import { useEffect, useState, useCallback } from 'react';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Send } from 'lucide-react';

// Define the shape of a sent verification request
interface SentVerificationRequest {
  id: string;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
  verifier: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
  } | null;
}

const SentRequestsList = () => {
  const supabase = useSupabaseClient();
  const [requests, setRequests] = useState<SentVerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSentRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const res = await fetch("/api/verifications/professional/sent", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed: ${res.status}`);
      }
      const data: SentVerificationRequest[] = await res.json();
      setRequests(data || []);
    } catch (err: any) {
      setError(err.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchSentRequests();
  }, [fetchSentRequests]);

  const getStatusVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case 'approved': return 'default';
      case 'pending': return 'secondary';
      case 'rejected': return 'destructive';
      default: return 'outline';
    }
  };

  if (loading) {
    return <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (error) {
    return <div className="text-destructive text-center py-10">Error loading requests: {error}</div>;
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        {requests.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">You have not sent any requests yet.</p>
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead>Verifier</TableHead><TableHead>Sent on</TableHead><TableHead className="text-end">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {requests.map((req) => (
                <TableRow key={req.id}>
                  <TableCell className="flex items-center gap-3">
                    <UserAvatar name={req.verifier?.full_name} src={req.verifier?.avatar_url} />
                    <div>
                      <div className="font-medium">{req.verifier?.full_name || 'Member'}</div>
                      <div className="text-sm text-muted-foreground">@{req.verifier?.username || 'user'}</div>
                    </div>
                  </TableCell>
                  <TableCell>{new Date(req.created_at).toLocaleDateString()}</TableCell>
                  <TableCell className="text-end"><Badge variant={getStatusVariant(req.status)}>{req.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};

const MyRequestsPage: NextPage = () => {
  return (
    <main className="page max-w-4xl">
      <PageHeader title="Requests I sent" description="People you asked to confirm your experience or education." back={{ href: '/settings/verification-inbox', label: 'Requests to confirm' }} />
      <SentRequestsList />
    </main>
  );
};

export const getServerSideProps: GetServerSideProps = async (context) => {
  const supabase = createPagesServerClient(context);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { redirect: { destination: '/auth', permanent: false } };
  return { props: { user } };
};

export default MyRequestsPage;