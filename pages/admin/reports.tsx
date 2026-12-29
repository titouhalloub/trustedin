import { Rows } from '@/components/motion';
import { PageHeader } from '@/components/PageHeader';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { REPORT_REASONS } from '@/lib/safety';

type Report = { id: string; target_type: string; target_id: string; reason: string; details: string | null; created_at: string; reporter: { full_name: string | null } | null };
type Deletion = { user_id: string; reason: string | null; requested_at: string; profile: { full_name: string | null } | null };

export default function AdminReports() {
  const { toast } = useToast();
  const [data, setData] = useState<{ reports: Report[]; deletions: Deletion[] } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/reports').catch(() => null);
    const answer = await response?.json().catch(() => null);
    if (response?.ok) { setData(answer); setError(''); } else setError(answer?.error || 'The reports could not be loaded.');
  }, []);
  useEffect(() => { load(); }, [load]);

  const decide = async (id: string, status: 'resolved' | 'dismissed') => {
    const response = await fetch('/api/admin/reports', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) }).catch(() => null);
    if (!response?.ok) toast({ variant: 'destructive', title: 'Not saved', description: (await response?.json().catch(() => null))?.error || 'Please try again.' });
    load();
  };

  return (
    <main className="page">
      <PageHeader title="Reports and requests" back={{ href: '/admin', label: 'Admin' }} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
      {data && (
        <>
          <Card>
            <CardHeader><CardTitle>Open reports ({data.reports.length})</CardTitle></CardHeader>
            <CardContent>
              {data.reports.length === 0 && <p className="text-sm text-muted-foreground">There are no open reports.</p>}
              <Rows className="divide-y">{data.reports.map((report) => (
                <li key={report.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{report.target_type}</Badge>
                      <span className="font-medium">{REPORT_REASONS.find((r) => r.value === report.reason)?.label}</span>
                    </p>
                    {report.details && <p className="whitespace-pre-wrap break-words">{report.details}</p>}
                    <p className="text-muted-foreground">
                      Reported by {report.reporter?.full_name || 'a former member'} on {new Date(report.created_at).toLocaleDateString()}.{' '}
                      {report.target_type === 'profile'
                        ? <Link className="underline" href={`/${encodeURIComponent(report.target_id)}`}>Open the profile</Link>
                        : <span className="break-all">Reference: {report.target_id}</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" onClick={() => decide(report.id, 'resolved')}>Mark as handled</Button>
                    <Button size="sm" variant="outline" onClick={() => decide(report.id, 'dismissed')}>Dismiss</Button>
                  </div>
                </li>
              ))}</Rows>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Account deletion requests ({data.deletions.length})</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">Delete the member in Supabase under Authentication. The request disappears with the account.</p>
              <Rows className="mt-2 divide-y text-sm">{data.deletions.map((row) => (
                <li key={row.user_id} className="py-3"><span className="font-medium">{row.profile?.full_name || 'Member'}</span>, {new Date(row.requested_at).toLocaleDateString()}<br /><code className="break-all text-xs">{row.user_id}</code></li>
              ))}</Rows>
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
