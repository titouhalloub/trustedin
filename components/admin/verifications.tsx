// components/admin/verifications.tsx
import { useEffect, useState, useCallback } from "react";
import { useSupabaseClient, useUser } from "@supabase/auth-helpers-react";
import { useRouter } from "next/router";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Eye, CheckCircle, XCircle } from "lucide-react";
import { useVisitorT } from '@/components/platform/visitor';

// Matches the shape from the API route
interface VerificationSubmission {
  id: string;
  created_at: string;
  verification_type: 'identity' | 'experience' | 'education';
  target_entity_id: string | null;
  document_url: string | null;
  user_id: string;
  profiles: {
    full_name: string | null;
    username: string | null;
  } | null;
}

const VerificationsManagementPage = () => {
  const { t, dateTime } = useVisitorT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const router = useRouter();
  const [submissions, setSubmissions] = useState<VerificationSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // ---------- ADMIN CHECK ----------
useEffect(() => {
  const checkAdmin = async () => {
    if (user === undefined) return;
    if (user === null) {
      console.warn("User not logged in — but bypassing.");
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const isAdmin = profile?.role === "admin";

    if (!isAdmin) {
      console.warn("⛔ Access denied — would normally redirect, but bypassing.");
      return;
    }
  };

  checkAdmin();
}, [user, supabase]);

  // --------------------------------------------------------------------------------------------

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error("Not authenticated");
      }

      const res = await fetch("/api/admin/verifications", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed: ${res.status}`);
      }

      const data: VerificationSubmission[] = await res.json();
      setSubmissions(data || []);
    } catch (err: any) {
      setError(t(err.message || "Unknown error"));
      console.error("Error fetching submissions:", err);
      if (err.message.includes("Forbidden") || err.message.includes("Not authenticated")) {
        router.replace("/admin/login?error=permission-denied");
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, router]);

  useEffect(() => {
    if (user) {
      fetchSubmissions();
    } else if (user === null) {
      router.replace("/admin/login");
    }
  }, [user, fetchSubmissions, router]);

  // The documents bucket is private: create a short-lived link only when an admin asks for it.
  const handleViewDocument = async (documentPath: string) => {
    // Open the tab during the click so the browser does not block it as a pop-up.
    const tab = window.open('', '_blank');
    if (!tab) {
      window.alert(t('Allow pop-ups for this site to view documents.'));
      return;
    }
    tab.opener = null;

    const { data, error: signError } = await supabase.storage
      .from('verification-documents')
      .createSignedUrl(documentPath, 60);

    if (signError || !data?.signedUrl) {
      tab.close();
      console.error('Could not open verification document:', signError);
      window.alert(t('Could not open this document.'));
      return;
    }
    tab.location.href = data.signedUrl;
  };

  const handleApprove = async (submissionId: string, userId: string) => {
    setUpdatingId(submissionId);
    try {
      const response = await fetch('/api/admin/verifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', submission_id: submissionId, user_id: userId }),
      });

      const responseText = await response.text();
      if (!response.ok) {
        let errorMsg = `Approval failed: ${response.statusText}`;
        try {
          const errorData = JSON.parse(responseText);
          errorMsg = errorData.error || errorMsg;
        } catch (e) { /* Not a JSON response, use statusText */ }
        throw new Error(errorMsg);
      }
      // Refetch submissions to get the updated list
      await fetch('/api/credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'earn_verification',
          verification_id: submissionId,
          verified_user_id: userId,
        }),
      }).catch(creditError => {
        // Log credit error but don't block the UI flow
        console.error('Failed to award credits:', creditError);
      });
      await fetchSubmissions();
    } catch (error) {
      console.error('Approval failed:', error);
      setError(error instanceof Error ? t(error.message) : t('Approval failed.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleReject = async (submissionId: string, userId: string) => {
    const notes = window.prompt(t('Reason for rejection (optional):'));
    if (notes === null) return; // User cancelled the prompt

    setUpdatingId(submissionId);
    try {
      const response = await fetch('/api/admin/verifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', submission_id: submissionId, user_id: userId, notes }),
      });

      const responseText = await response.text();
      if (!response.ok) {
        let errorMsg = `Rejection failed: ${response.statusText}`;
        try {
          const errorData = JSON.parse(responseText);
          errorMsg = errorData.error || errorMsg;
        } catch (e) { /* Not a JSON response, use statusText */ }
        throw new Error(errorMsg);
      }
      // Refetch submissions to get the updated list
      await fetchSubmissions();
    } catch (error) {
      console.error('Rejection failed:', error);
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Documents to check')}</CardTitle>
        <CardDescription>
          {submissions.length === 1 ? t('1 document is waiting.') : t('Documents waiting: {n}', { n: submissions.length })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <div className="text-destructive text-center py-10">
            {t('Error loading submissions: {error}', { error })}
          </div>
        ) : submissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('Nothing to check right now.')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('User')}</TableHead>
                <TableHead>{t('Type')}</TableHead>
                <TableHead>{t('Submitted On')}</TableHead>
                <TableHead>{t('Document')}</TableHead>
                <TableHead className="text-end">{t('Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map((sub) => (
                <TableRow key={sub.id}>
                  <TableCell className="font-medium">
                    <div className="font-medium">{sub.profiles?.full_name || '–'}</div>
                    <div className="text-sm text-muted-foreground">
                      <bdi>@{sub.profiles?.username || 'user'}</bdi>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{sub.verification_type}</Badge>
                  </TableCell>
                  <TableCell>
                    {dateTime(sub.created_at)}
                  </TableCell>
                  <TableCell>
                    {sub.document_url ? (
                      <button
                        type="button"
                        onClick={() => handleViewDocument(sub.document_url as string)}
                        className="text-primary underline flex items-center gap-1"
                      >
                        <Eye className="h-4 w-4" /> {t('View')}
                      </button>
                    ) : (
                      <span className="text-sm text-muted-foreground">{t('No document')}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="flex gap-2 justify-end">
                      <Button size="icon" variant="outline" aria-label={t('Approve')} title={t('Approve')} onClick={() => handleApprove(sub.id, sub.user_id)} disabled={!!updatingId}>
                        {updatingId === sub.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4 text-success" />}
                      </Button>
                      <Button size="icon" variant="destructive" aria-label={t('Reject')} title={t('Reject')} onClick={() => handleReject(sub.id, sub.user_id)} disabled={!!updatingId}>
                        {updatingId === sub.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default VerificationsManagementPage;
