import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import AssistantProgress, { ProgressStep } from '@/components/recruiter/AssistantProgress';
import { embedQuery, ensureEmbeddings } from '@/lib/semantic';
import { EMPTY_REQUIREMENTS, Priority, RoleRequirements, buildModel, splitList } from '@/lib/recruiterModel';

interface Project { id: number; name: string }
interface Model { id: string; project_id: number; version: number; status: string; role_title: string | null; notes: string | null; config: any; created_at: string }
interface Template { id: string; persona: string | null; notes: string | null; config: any }

const PRIORITIES: Priority[] = ['off', 'low', 'normal', 'high'];

export default function RecruiterScoringPage() {
  const supabase = useSupabaseClient();
  const user = useUser();
  const { toast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [general, setGeneral] = useState<any>(null);
  const [baseId, setBaseId] = useState('general');
  const [req, setReq] = useState<RoleRequirements>(EMPTY_REQUIREMENTS);
  const [lists, setLists] = useState({ skills: '', preferred: '', locations: '', industries: '', keywords: '', githubLanguages: '', repoKeywords: '' });
  const [priorities, setPriorities] = useState<Record<string, Priority>>({});
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<ProgressStep[]>([]);
  const [failure, setFailure] = useState<{ message: string; hint?: string } | null>(null);
  const [view, setView] = useState<Model | null>(null);
  const [backtest, setBacktest] = useState<any>(null);
  const [suggestion, setSuggestion] = useState<any>(null);

  const base = useMemo(() => (baseId === 'general' ? general : templates.find((t) => t.id === baseId)?.config) || null, [baseId, general, templates]);
  const blockKeys = useMemo(() => [...Object.keys(base?.blocks || {}), 'role_fit'], [base]);

  const loadModels = useCallback(async (pid: number) => {
    const { data } = await supabase.from('scoring_profiles').select('id, project_id, version, status, role_title, notes, config, created_at')
      .eq('kind', 'recruiter').eq('project_id', pid).order('version', { ascending: false });
    setModels((data as Model[]) || []);
  }, [supabase]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [p, t] = await Promise.all([
        supabase.from('recruiter_projects').select('id, name').eq('recruiter_id', user.id).eq('status', 'active'),
        supabase.from('scoring_profiles').select('id, persona, notes, config').eq('kind', 'template'),
      ]);
      setProjects((p.data as Project[]) || []);
      setTemplates((t.data as Template[]) || []);
    })();
  }, [supabase, user]);

  // The general profile is the starting point when no template is chosen.
  useEffect(() => {
    supabase.from('scoring_profiles').select('config').eq('kind', 'platform').eq('status', 'active').eq('persona', 'general').maybeSingle()
      .then(({ data }) => { if (data) setGeneral((data as any).config); });
  }, [supabase]);

  useEffect(() => { if (projectId) loadModels(projectId); else setModels([]); }, [projectId, loadModels]);

  const currentReq = (): RoleRequirements => ({
    ...req,
    skills: splitList(lists.skills), preferredSkills: splitList(lists.preferred),
    locations: splitList(lists.locations), industries: splitList(lists.industries), keywords: splitList(lists.keywords),
    githubLanguages: splitList(lists.githubLanguages), repoKeywords: splitList(lists.repoKeywords),
  });

  const save = async (activate: boolean) => {
    if (!projectId || !base) return;
    const project = projects.find((p) => p.id === projectId);
    setBusy(true);
    const requirements = currentReq();
    if (requirements.roleDescription.trim().length >= 20 && !(await embedQuery(supabase, requirements.roleDescription.trim()))) {
      setBusy(false);
      toast({ title: 'Could not embed the description', description: 'Semantic matching is unavailable right now. Try again, or clear that field.', variant: 'destructive' });
      return;
    }
    const config = buildModel(base, requirements, priorities);
    const { error } = await supabase.rpc('recruiter_save_model', {
      p_project_id: projectId, p_role_title: project?.name || 'Role', p_config: config, p_notes: 'Built in the model builder', p_activate: activate, p_source: 'manual',
    });
    setBusy(false);
    if (error) { toast({ title: 'Could not save', description: error.message, variant: 'destructive' }); return; }
    toast({ title: activate ? 'Model saved and active' : 'Draft saved' });
    loadModels(projectId);
  };

  const activate = async (id: string) => {
    setBusy(true);
    const { error } = await supabase.rpc('recruiter_activate_model', { p_id: id });
    setBusy(false);
    if (error) toast({ title: 'Could not activate', description: error.message, variant: 'destructive' });
    else if (projectId) loadModels(projectId);
  };

  // Label a candidate from the backtest table (same per-role labels as Candidate Search).
  const labelCandidate = async (candidateId: string, verdict: 'fit' | 'no_fit' | null) => {
    if (!projectId) return;
    const { error } = await supabase.rpc('recruiter_set_feedback', { p_project_id: projectId, p_candidate: candidateId, p_verdict: verdict });
    if (error) { toast({ title: 'Could not save the label', description: error.message, variant: 'destructive' }); return; }
    setBacktest((cur: any) => cur && { ...cur, rows: (cur.rows || []).map((r: any) => (r.id === candidateId ? { ...r, verdict } : r)) });
  };

  const runBacktest = async (id: string) => {
    if (!projectId) return;
    setBusy(true);
    const sample = [
      ...(((await supabase.from('recruiter_candidate_feedback').select('candidate_id').eq('project_id', projectId)).data as any[]) || []).map((r) => r.candidate_id),
      ...(((await supabase.from('profiles').select('id').order('trust_score', { ascending: false }).limit(30)).data as any[]) || []).map((r) => r.id),
    ];
    await ensureEmbeddings(supabase, Array.from(new Set<string>(sample)));
    const { data, error } = await supabase.rpc('recruiter_backtest', { p_model_id: id, p_compare_id: null });
    setBusy(false);
    if (error) { toast({ title: 'Backtest failed', description: error.message, variant: 'destructive' }); return; }
    setBacktest(data);
  };

  const suggest = async (id: string) => {
    setBusy(true);
    const { data, error } = await supabase.rpc('recruiter_suggest_weights', { p_model_id: id });
    setBusy(false);
    if (error) { toast({ title: 'Could not suggest changes', description: error.message, variant: 'destructive' }); return; }
    setSuggestion(data);
  };

  const saveSuggestion = async () => {
    if (!projectId || !suggestion?.config) return;
    const project = projects.find((p) => p.id === projectId);
    setBusy(true);
    const { error } = await supabase.rpc('recruiter_save_model', {
      p_project_id: projectId, p_role_title: project?.name || 'Role', p_config: suggestion.config,
      p_notes: `Weights suggested from ${suggestion.fit} fit / ${suggestion.no_fit} not-a-fit labels`, p_activate: false, p_source: 'manual',
    });
    setBusy(false);
    if (error) { toast({ title: 'Could not save', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Saved as a draft', description: 'Backtest it, then activate it if you like the ranking.' });
    setSuggestion(null);
    loadModels(projectId);
  };

  const activeModel = models.find((m) => m.status === 'active') || null;

  const askAssistant = async () => {
    if (!projectId) return;
    setBusy(true); setSteps([]); setFailure(null);
    const upsert = (e: ProgressStep) => setSteps((cur) => (cur.some((x) => x.id === e.id) ? cur.map((x) => (x.id === e.id ? e : x)) : [...cur, e]));
    let result: any = null;
    try {
      const r = await fetch('/api/recruiter/scoring-assistant', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, description }),
      });
      if (!r.body || !(r.headers.get('content-type') || '').includes('ndjson')) {
        const j = await r.json().catch(() => ({}));
        result = { ok: false, message: j.error || j.message || `The server answered ${r.status}.` };
      } else {
        const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
            if (!line) continue;
            try { const ev = JSON.parse(line); if (ev.type === 'step') upsert(ev); else if (ev.type === 'result') result = ev; } catch { /* ignore partial line */ }
          }
        }
      }
    } catch (e: any) {
      result = { ok: false, message: 'Could not reach the server.', hint: e?.message };
    }
    setBusy(false);
    if (!result) result = { ok: false, message: 'The connection closed before the assistant finished (the request may have timed out after 60 seconds).', hint: 'Try again; free models can be slow.' };
    if (result.ok) { toast({ title: 'Draft ready', description: result.message }); loadModels(projectId); }
    else setFailure({ message: result.message, hint: result.hint });
  };

  return (
    <RecruiterDashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Scoring models</h1>
          <p className="text-sm text-muted-foreground">Build a model for each role you hire for. It scores candidates in your search, out of 1000, on what matters for that role.</p>
        </div>

        <Card>
          <CardHeader><CardTitle>1. Choose the role</CardTitle><CardDescription>Roles are your projects.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {projects.length === 0 && <p className="text-sm text-muted-foreground">Create a project first in Projects.</p>}
            {projects.map((p) => (
              <Button key={p.id} size="sm" variant={p.id === projectId ? 'default' : 'outline'} onClick={() => { setProjectId(p.id); setView(null); setBacktest(null); setSuggestion(null); }}>{p.name}</Button>
            ))}
          </CardContent>
        </Card>

        {projectId && (
          <>
            <Card>
              <CardHeader><CardTitle>2. Describe the role (assistant)</CardTitle><CardDescription>Paste the job description. The assistant drafts a model for you to review; nothing is applied until you activate it.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <Textarea rows={6} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Senior backend engineer, 5+ years, Go and PostgreSQL, remote in Europe..." />
                <Button disabled={busy || description.trim().length < 30} onClick={askAssistant}>Draft a model with the assistant</Button>
                {steps.length > 0 && <div className="rounded-md border p-4"><AssistantProgress steps={steps} /></div>}
                {failure && (
                  <div className="rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm" role="alert">
                    <p className="font-medium text-destructive">Assistant could not help</p>
                    <p>{failure.message}</p>
                    {failure.hint && <p className="mt-1 text-muted-foreground">What to do: {failure.hint}</p>}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {description.trim().length < 30
                    ? `${description.trim().length}/30 characters. Add a sentence or two (skills, experience, domain) so the assistant has enough to work with.`
                    : 'Ready.'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Or build it yourself</CardTitle><CardDescription>Pick a starting point, add the role requirements, and set how much each area matters.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <Label>Starting point</Label>
                  <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={baseId} onChange={(e) => setBaseId(e.target.value)}>
                    <option value="general">General (Trust Score weights)</option>
                    {templates.map((t) => <option key={t.id} value={t.id}>{(t.persona || 'template').replace('_', ' ')} template</option>)}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label>Required skills (comma-separated)</Label><Input value={lists.skills} onChange={(e) => setLists({ ...lists, skills: e.target.value })} placeholder="Go, PostgreSQL" /></div>
                  <div className="space-y-1"><Label>Nice-to-have skills</Label><Input value={lists.preferred} onChange={(e) => setLists({ ...lists, preferred: e.target.value })} placeholder="Kubernetes" /></div>
                  <div className="space-y-1"><Label>Min years of experience</Label><Input type="number" min={0} value={req.minYears} onChange={(e) => setReq({ ...req, minYears: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Max years of experience</Label><Input type="number" min={0} value={req.maxYears} onChange={(e) => setReq({ ...req, maxYears: e.target.value })} /></div>
                  <div className="space-y-1"><Label>Locations</Label><Input value={lists.locations} onChange={(e) => setLists({ ...lists, locations: e.target.value })} placeholder="Berlin, Remote" /></div>
                  <div className="space-y-1"><Label>Industries</Label><Input value={lists.industries} onChange={(e) => setLists({ ...lists, industries: e.target.value })} placeholder="Fintech" /></div>
                  <div className="space-y-1 sm:col-span-2"><Label>Keywords in headline, bio or job titles</Label><Input value={lists.keywords} onChange={(e) => setLists({ ...lists, keywords: e.target.value })} placeholder="backend, platform" /></div>
                  <div className="space-y-1"><Label>GitHub languages (public repos)</Label><Input value={lists.githubLanguages} onChange={(e) => setLists({ ...lists, githubLanguages: e.target.value })} placeholder="Go, TypeScript" /></div>
                  <div className="space-y-1"><Label>Keywords in repo names, descriptions or topics</Label><Input value={lists.repoKeywords} onChange={(e) => setLists({ ...lists, repoKeywords: e.target.value })} placeholder="payments, api" /></div>
                  <p className="text-xs text-muted-foreground sm:col-span-2">GitHub signals also reward recently maintained repos and the best repo's stars. Only candidates who connected GitHub (and synced since this feature) have repository data.</p>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Describe the ideal candidate (matched by meaning)</Label>
                  <Textarea rows={3} value={req.roleDescription} onChange={(e) => setReq({ ...req, roleDescription: e.target.value })}
                    placeholder="Backend engineer who has built payment APIs and cares about reliability" />
                  <p className="text-xs text-muted-foreground">Compared with each profile's headline, bio, skills and job titles. English only for now. Leave empty to skip.</p>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={req.openToWork} onChange={(e) => setReq({ ...req, openToWork: e.target.checked })} /> Reward candidates who are open to work</label>
                <div className="space-y-2">
                  <Label>How much each area matters</Label>
                  {blockKeys.map((k) => (
                    <div key={k} className="flex items-center justify-between gap-2 text-sm">
                      <span>{k === 'role_fit' ? 'Role fit (your requirements)' : base?.blocks?.[k]?.label || k}</span>
                      <div className="flex gap-1">
                        {PRIORITIES.map((p) => {
                          const cur = priorities[k] ?? (k === 'role_fit' ? 'high' : 'normal');
                          return <Button key={p} size="sm" variant={cur === p ? 'default' : 'outline'} onClick={() => setPriorities({ ...priorities, [k]: p })}>{p}</Button>;
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={busy || !base} onClick={() => save(false)}>Save as draft</Button>
                  <Button disabled={busy || !base} onClick={() => save(true)}>Save and activate</Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Versions</CardTitle><CardDescription>Only one version is active per role. Activating another switches instantly and keeps history.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {models.length === 0 && <p className="text-sm text-muted-foreground">No model for this role yet.</p>}
                {models.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
                    <span className="font-medium">v{m.version}</span>
                    <Badge variant={m.status === 'active' ? 'default' : 'secondary'}>{m.status}</Badge>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{m.notes}</span>
                    <Button size="sm" variant="ghost" onClick={() => setView(view?.id === m.id ? null : m)}>Details</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => runBacktest(m.id)}>Backtest</Button>
                    {m.status !== 'active' && <Button size="sm" disabled={busy} onClick={() => activate(m.id)}>Activate</Button>}
                  </div>
                ))}
                {view && (
                  <div className="space-y-1 text-sm">
                    {Object.entries<any>(view.config.blocks || {}).map(([k, b]) => (
                      <div key={k} className="flex justify-between border-b py-1"><span>{b.label || k}</span><span className="text-muted-foreground">{b.max} points</span></div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {backtest && (
              <Card>
                <CardHeader>
                  <CardTitle>Backtest: v{backtest.model_version}{backtest.compare_version ? ` vs active v${backtest.compare_version}` : ''}</CardTitle>
                  <CardDescription>
                    Ranks your labelled candidates plus the top profiles by Trust Score. Nothing here changes any model.
                    {backtest.summary?.fit_avg_rank_a != null && backtest.summary?.no_fit_avg_rank_a != null &&
                      ` On your labels, good fits sit at average rank ${backtest.summary.fit_avg_rank_a} and not-a-fits at ${backtest.summary.no_fit_avg_rank_a} (lower is better).`}
                    {backtest.compare_version && ` ${backtest.summary?.top10_overlap ?? 0} of the top 10 are the same; ${backtest.summary?.moved_5_plus ?? 0} candidates move 5 places or more.`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-left text-muted-foreground">
                      <th className="py-1 pr-2">Candidate</th><th className="pr-2">Your label</th><th className="pr-2">v{backtest.model_version}</th>
                      {backtest.compare_version && <th className="pr-2">v{backtest.compare_version}</th>}
                    </tr></thead>
                    <tbody>
                      {(backtest.rows || []).map((r: any) => (
                        <tr key={r.id} className="border-b">
                          <td className="py-1 pr-2">{r.full_name || 'Unnamed'}{r.is_me && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</td>
                          <td className="pr-2">
                            <div className="flex flex-wrap gap-1">
                              <Button size="sm" className="h-7 px-2 text-xs" variant={r.verdict === 'fit' ? 'default' : 'outline'} aria-pressed={r.verdict === 'fit'}
                                onClick={() => labelCandidate(r.id, r.verdict === 'fit' ? null : 'fit')}>Good fit</Button>
                              <Button size="sm" className="h-7 px-2 text-xs" variant={r.verdict === 'no_fit' ? 'destructive' : 'outline'} aria-pressed={r.verdict === 'no_fit'}
                                onClick={() => labelCandidate(r.id, r.verdict === 'no_fit' ? null : 'no_fit')}>Not a fit</Button>
                            </div>
                          </td>
                          <td className="pr-2">#{r.rank_a} ({r.score_a})</td>
                          {backtest.compare_version && <td className="pr-2">#{r.rank_b} ({r.score_b})</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Learn from your labels</CardTitle>
                <CardDescription>
                  Mark candidates as Good fit or Not a fit in Candidate Search. With at least 3 of each, we can suggest small weight changes (up to 20% per signal)
                  based on what your good fits have in common. It only shows a pattern in your labels, not a cause, and it is saved as a draft you review and backtest.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button variant="outline" disabled={busy || !activeModel} onClick={() => activeModel && suggest(activeModel.id)}>
                  {activeModel ? `Suggest changes to active v${activeModel.version}` : 'Activate a model first'}
                </Button>
                {suggestion && !suggestion.ready && (
                  <p className="text-sm text-muted-foreground">
                    Not enough labels yet: {suggestion.fit} good fit and {suggestion.no_fit} not a fit. Need at least {suggestion.needed} of each.
                  </p>
                )}
                {suggestion?.ready && (
                  <div className="space-y-2 text-sm">
                    <p>Based on {suggestion.fit} good fits and {suggestion.no_fit} not-a-fits.</p>
                    {(suggestion.changes || []).length === 0 && <p className="text-muted-foreground">Your labels do not clearly favour any change, so the weights stay as they are.</p>}
                    {(suggestion.changes || []).map((c: any) => (
                      <div key={`${c.block}-${c.signal}`} className="flex justify-between border-b py-1">
                        <span>{c.signal.replace(/_/g, ' ')}</span>
                        <span className="text-muted-foreground">{c.from} to {c.to} (good fits {Math.round(c.fit_avg * 100)}%, not-a-fits {Math.round(c.no_fit_avg * 100)}%)</span>
                      </div>
                    ))}
                    {(suggestion.changes || []).length > 0 && <Button disabled={busy} onClick={saveSuggestion}>Save as a draft version</Button>}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </RecruiterDashboardLayout>
  );
}
