import { EmptyState, PageHeader } from '@/components/PageHeader';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, ShieldCheck, Clock, AlertTriangle } from 'lucide-react'; 
import DocumentUploadForm from '@/components/verification/DocumentUploadForm';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';
import DiditVerificationCard from '@/components/verification/DiditVerificationCard';

type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export default function VerificationPage() {
  const user = useUser();
  const supabase = useSupabaseClient();
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const fetchVerificationStatus = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('verification_level')
          .eq('id', user.id)
          .single();

        if (error) throw error;
        setStatus(data?.verification_level as VerificationStatus || 'unverified');
      } catch (error: any) {
        console.error('Error fetching verification status:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchVerificationStatus();
  }, [user, supabase]);

  const handleManualSubmission = () => {
    setStatus('pending');
    toast({
      title: "Submission Received",
      description: "Your document has been submitted for review. We'll notify you once it's processed.",
    });
  };

  if (loading) {
    return <p role="status" className="page text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <main className="page max-w-3xl">
      <PageHeader title="Confirm your identity" back={{ href: '/settings', label: 'Settings' }} description="Until your identity is confirmed, your Trust Score cannot go above 399." />
      {status === 'verified' || status === 'pending' ? (
        <EmptyState title={status === 'verified' ? 'Your identity is confirmed' : 'We are checking your document'} action={<Button asChild variant="outline"><Link href="/profile">Go to my profile</Link></Button>}>
          {status === 'verified' ? 'Other members see the check mark next to your name.' : 'This can take up to 24 hours. You do not need to do anything.'}
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {status === 'rejected' && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">Your last document was not accepted. Please try again.</p>}
          <DiditVerificationCard />
          <DocumentUploadForm onSubmission={handleManualSubmission} />
        </div>
      )}
    </main>
  );
}
