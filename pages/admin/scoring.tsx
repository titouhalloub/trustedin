import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';

const PERSONAS = ['general'];

interface SP { id: string; persona: string; version: number; status: string; config: any; notes: string | null; created_at: string }
interface Proposal { id: string; persona: string; rationale: string; backtest: any; status: string; created_by: string; created_at: string }
interface Report { id: string; body: string; created_at: string }
interface Audit { id: number; actor: string; action: string; created_at: string }

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-green-600 text-white', shadow: 'bg-amber-500 text-white', draft: '', archived: 'opacity-60',
};

export default function ScoringAdminPage() {
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [persona, setPersona] = useState('general');
  const [profiles, setProfiles] = useState<SP[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [json, setJson] = useState('');
  const [notes, setNotes] = useState('');
  const [backtest, setBacktest] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, pr, r, a] = await Promise.all([
      supabase.from('scoring_profiles').select('*').order('persona').order('version', { ascending: false }),
      supabase.from('scoring_proposals').select('*').order('created_at', { ascending: false }).limit(20),
      supabase.from('scoring_reports').select('id, body, created_at').order('created_at', { ascending: false }).limit(3),
      supabase.from('scoring_audit_log').select('id, actor, action, created_at').order('created_at', { ascending: false }).limit(15),
    ]);
    setProfiles((p.data as SP[]) || []);
    setProposals((pr.data as Proposal[]) || []);
    setReports((r.data as Report[]) || []);
    setAudit((a.data as Audit[]) || []);
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return;
    supabase.rpc('is_scoring_admin').then(({ data }) => {
      setIsAdmin(data === true);
      if (data === true) load();
    });
  }, [supabase, load]);

  const rpc = async (fn: string, args: Record<string, unknown>, ok: string) => {
    setBusy(true);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) {
      toast({ title: 'Failed', description: error.message, variant: 'destructive' });
      return null;
    }
    toast({ title: ok });
    await load();
    return data ?? true;
  };

  // The database recalculates the first members at once; this finishes the rest in batches.
  const recalculate = async (fn: string, args: Record<string, unknown>, ok: string) => {
    if ((await rpc(fn, args, ok)) === null) return;
    setBusy(true);
    let total = 0;
    for (let round = 0; round < 50; round += 1) {
      const response = await fetch('/api/cron/refresh-scores', { method: 'POST' }).catch(() => null);
      const answer = await response?.json().catch(() => null);
      if (!response?.ok) {
        toast({ title: 'Some scores are not updated yet', description: answer?.error || 'The daily update will finish them.', variant: 'destructive' });
        break;
      }
      total += answer.refreshed;
      if (answer.finished) {
        toast(answer.failed
          ? { title: `${answer.failed} scores could not be calculated`, description: `${total} more recalculated. The member ids are in the server log.`, variant: 'destructive' }
          : { title: 'All scores are up to date', description: `${total} more recalculated.` });
        break;
      }
    }
    setBusy(false);
  };

  const parse = (): any | null => {
    try { return JSON.parse(json); } catch { toast({ title: 'Invalid JSON', variant: 'destructive' }); return null; }
  };

  const runBacktest = async (cfg: any) => {
    const data = await rpc('admin_backtest', { p_config: cfg, p_persona: persona }, 'Backtest done');
    if (data) setBacktest(data);
  };

  const runAgent = async () => {
    setBusy(true);
    const r = await fetch('/api/admin/scoring-agent', { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    toast({ title: r.ok ? 'Agent finished' : 'Agent did not run', description: j.message || j.error, variant: r.ok ? undefined : 'destructive' });
    load();
  };

  if (isAdmin === null) return <main className="page text-sm">Loading…</main>;
  if (!isAdmin) return <main className="page text-sm">This page is for administrators.</main>;

  const mine = profiles.filter((p) => p.persona === persona && (p as any).kind === 'platform');
  const pending = proposals.filter((p) => p.status === 'pending');

  return (
    <main className="page space-y-6 pb-24">
      <PageHeader title="Trust Score settings" back={{ href: '/admin', label: 'Admin' }}
        actions={<Button variant="outline" disabled={busy} onClick={runAgent}>Run agent now</Button>} />

      <div className="flex flex-wrap gap-2">
        {PERSONAS.map((p) => (
          <Button key={p} size="sm" variant={p === persona ? 'default' : 'outline'} onClick={() => { setPersona(p); setBacktest(null); }}>
            {p.replace('_', ' ')}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Versions: {persona.replace('_', ' ')}</CardTitle>
          <CardDescription>Shadow profiles are scored alongside the active one without affecting anyone. Publishing recomputes every score.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {mine.length === 0 && <p className="text-sm text-muted-foreground">No versions yet.</p>}
          {mine.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
              <span className="font-medium">v{p.version}</span>
              <Badge className={STATUS_STYLE[p.status]} variant={p.status === 'draft' ? 'secondary' : 'default'}>{p.status}</Badge>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{p.notes}</span>
              <Button size="sm" variant="ghost" onClick={() => { setJson(JSON.stringify(p.config, null, 2)); setBacktest(null); }}>Load</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => runBacktest(p.config)}>Backtest</Button>
              {p.status === 'draft' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => rpc('admin_set_shadow', { p_id: p.id }, 'Shadow mode on')}>Shadow</Button>}
              {p.status !== 'active' && <Button size="sm" disabled={busy} onClick={() => { if (confirm('Publish this version and recompute every score?')) recalculate('admin_publish_scoring_profile', { p_id: p.id }, 'Published'); }}>Publish</Button>}
            </div>
          ))}
          {mine.some((p) => p.status === 'archived') && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (confirm('Roll back to the previous version?')) recalculate('admin_rollback_scoring', { p_persona: persona }, 'Rolled back'); }}>
              Roll back to previous
            </Button>
          )}
          {backtest && (
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(backtest, null, 2)}</pre>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Editor</CardTitle>
          <CardDescription>Blocks, signals (from the vetted catalogue), weights, caps and curves. The server rejects unknown signals and unsafe values.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea value={json} onChange={(e) => setJson(e.target.value)} rows={16} className="font-mono text-xs" placeholder="Load a version, edit it, then save it as a new draft." />
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes for this version" />
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy || !json} onClick={() => { const c = parse(); if (c) runBacktest(c); }}>Backtest JSON</Button>
            <Button disabled={busy || !json} onClick={() => { const c = parse(); if (c) rpc('admin_save_scoring_draft', { p_persona: persona, p_config: c, p_notes: notes }, 'Draft saved'); }}>Save as new draft</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Agent proposals ({pending.length} pending)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {proposals.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
          {proposals.map((p) => (
            <div key={p.id} className="space-y-2 rounded-md border p-3 text-sm">
              <div className="flex items-center gap-2"><Badge variant="secondary">{p.persona}</Badge><Badge>{p.status}</Badge></div>
              <p className="whitespace-pre-wrap">{p.rationale}</p>
              <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(p.backtest)}</pre>
              {p.status === 'pending' && (
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={() => rpc('admin_decide_proposal', { p_id: p.id, p_approve: true }, 'Approved as a draft')}>Approve as draft</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => rpc('admin_decide_proposal', { p_id: p.id, p_approve: false }, 'Rejected')}>Reject</Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Latest agent reports</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {reports.length === 0 && <p className="text-sm text-muted-foreground">No report yet.</p>}
          {reports.map((r) => (
            <div key={r.id}>
              <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap text-sm">{r.body}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Audit log</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-xs text-muted-foreground">
          {audit.map((a) => (
            <div key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.actor.startsWith('admin') ? 'admin' : a.actor} · {a.action}</div>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
