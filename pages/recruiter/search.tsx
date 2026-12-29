import { Pager } from '@/components/Pager';
import { PageHeader } from '@/components/PageHeader';
import { ROLE_TEMPLATES, TEMPLATE_LANGUAGES, templateCriteria, type RoleTemplate } from '@/lib/roleTemplates';

import { useEffect, useState } from 'react';
import RecruiterDashboardLayout from './RecruiterDashboardLayout';
import { CandidateCard } from '@/components/marketplace/CandidateCard'; // ✅ FIXED
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { Input } from '@/components/ui/input'; // ✅ FIXED
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Save, SlidersHorizontal, X } from 'lucide-react';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { useDebounce } from 'use-debounce';
import { useToast } from '@/components/ui/use-toast';
import { embedQuery, ensureEmbeddings, semanticPercent } from '@/lib/semantic';
import { useVisitorT } from '@/components/platform/visitor';

interface Project {
  id: number;
  name: string;
}

interface SavedSearch {
  id: number;
  name: string;
  query_params: {
    searchQuery: string;
    skills: string;
    sortBy: string;
    // Add other filter properties as needed
    [key: string]: any;
  };
}
interface Candidate {
  id: string;
  full_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  trust_score: number;
  reputation_points: number;
  assessed?: string[] | null;
}

interface SearchFilters {
  searchQuery: string;
  skills: string;
  jobTitle: string;
  company: string;
  school: string;
  location: string;
  industry: string;
  languages: string;
  assessedOnly: string;
  minExperience: string;
  maxExperience: string;
  graduationYear: string;
  isVeteran: '' | 'true' | 'false' | 'any';
  openToWork: '' | 'on-site' | 'remote' | 'hybrid' | 'any';
  minTrustScore: string;
}

const CandidateSearchPage = () => {
  const { t, label } = useVisitorT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const { toast } = useToast();

  // Project and Saved Search State
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);

  // Search and Filter State
  const initialFilters: SearchFilters = {
    searchQuery: '',
    skills: '',
    jobTitle: '',
    company: '',
    school: '',
    location: '',
    industry: '',
    languages: '',
    assessedOnly: '',
    minExperience: '',
    maxExperience: '',
    graduationYear: '',
    isVeteran: '',
    openToWork: '',
    minTrustScore: '',
  };
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [debouncedFilters] = useDebounce(filters, 500);

  // Results State
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [sortBy, setSortBy] = useState('relevance'); // 'relevance', 'score_desc', 'score_asc'
  const [loading, setLoading] = useState(false);
  const [activeModelId, setActiveModelId] = useState<string | null>(null);
  const [fitMap, setFitMap] = useState<Record<string, number>>({});
  const [semanticText, setSemanticText] = useState('');
  const [smartAssessedOnly, setSmartAssessedOnly] = useState(false);
  const [semanticHash, setSemanticHash] = useState<string | null>(null);
  const [semanticMap, setSemanticMap] = useState<Record<string, number>>({});
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [verdicts, setVerdicts] = useState<Record<string, 'fit' | 'no_fit'>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCandidates, setTotalCandidates] = useState(0);
  const candidatesPerPage = 50; // search pool; ranked by role fit on the client
  const [showBest, setShowBest] = useState(false);
  const [visible, setVisible] = useState(10); // shortlist size; "Show more" adds 10
  const [smartText, setSmartText] = useState('');
  const [smartBusy, setSmartBusy] = useState(false);
  const [smartCriteria, setSmartCriteria] = useState<any | null>(null);
  const [smartResults, setSmartResults] = useState<any[] | null>(null);
  const [smartNote, setSmartNote] = useState('');
  const [tplLang, setTplLang] = useState('French');


  // Fetch recruiter's projects
  useEffect(() => {
    if (!user) return;
    const fetchProjects = async () => {
      const { data } = await supabase
        .from('recruiter_projects')
        .select('id, name')
        .eq('recruiter_id', user.id)
        .eq('status', 'active');
      setProjects(data || []);
    };
    fetchProjects();
  }, [user, supabase]);

  // Fetch saved searches when a project is selected
  useEffect(() => {
    if (!selectedProjectId) {
      setSavedSearches([]);
      return;
    }
    const fetchSavedSearches = async () => {
      const { data } = await supabase.from('saved_searches').select('*').eq('project_id', selectedProjectId);
      setSavedSearches(data || []);
    };
    fetchSavedSearches();
  }, [selectedProjectId, supabase]);

  // The active scoring model of the selected role (project), if any.
  useEffect(() => {
    setActiveModelId(null);
    setFitMap({});
    if (!selectedProjectId) return;
    supabase.from('scoring_profiles').select('id').eq('kind', 'recruiter').eq('status', 'active')
      .eq('project_id', selectedProjectId).maybeSingle()
      .then(({ data }) => {
        const id = (data as any)?.id || null;
        setActiveModelId(id);
        if (id) setSortBy((cur) => (cur === 'relevance' ? 'fit_desc' : cur));
      });
  }, [selectedProjectId, supabase]);

  // Fit / no-fit labels this recruiter gave for the selected role.
  useEffect(() => {
    setVerdicts({});
    if (!selectedProjectId) return;
    supabase.from('recruiter_candidate_feedback').select('candidate_id, verdict').eq('project_id', selectedProjectId)
      .then(({ data }) => {
        const m: Record<string, 'fit' | 'no_fit'> = {};
        (data as any[] | null)?.forEach((r) => { m[r.candidate_id] = r.verdict; });
        setVerdicts(m);
      });
  }, [selectedProjectId, supabase]);

  const giveVerdict = async (candidateId: string, verdict: 'fit' | 'no_fit' | null) => {
    if (!selectedProjectId) return;
    const prev = verdicts;
    setVerdicts((v) => { const n = { ...v }; if (verdict) n[candidateId] = verdict; else delete n[candidateId]; return n; });
    const { error } = await supabase.rpc('recruiter_set_feedback', { p_project_id: selectedProjectId, p_candidate: candidateId, p_verdict: verdict });
    if (error) setVerdicts(prev);
  };

  const runSmart = async () => {
    const q = smartText.trim();
    if (q.length < 3) return;
    setSmartBusy(true); setSmartNote(''); setVisible(10);
    try {
      const r = await fetch('/api/recruiter/smart-search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Search failed');
      setSmartCriteria(j.criteria);
      if (j.note) setSmartNote(j.note);
      const { data, error } = await supabase.rpc('smart_search_candidates', { p_criteria: smartAssessedOnly ? { ...j.criteria, require_assessed: true } : j.criteria, p_limit: 50, p_min: 35 });
      if (error) throw new Error(error.message);
      setSmartResults(data || []);
    } catch (e: any) {
      toast({ title: t('Smart search failed'), description: e.message, variant: 'destructive' });
    }
    setSmartBusy(false);
  };

  // Ready-made role search (BPO templates): the chosen language is required and weighs heavily.
  const runTemplate = async (tpl: RoleTemplate) => {
    setSmartBusy(true); setSmartNote(t('{role}, {language} required', { role: t(tpl.label), language: t(tplLang) })); setVisible(10); setSmartText('');
    try {
      const criteria = { ...templateCriteria(tpl, tplLang), ...(smartAssessedOnly ? { require_assessed: true } : {}) };
      setSmartCriteria(criteria);
      const { data, error } = await supabase.rpc('smart_search_candidates', { p_criteria: criteria, p_limit: 50, p_min: 30 });
      if (error) throw new Error(error.message);
      setSmartResults(data || []);
    } catch (e: any) {
      toast({ title: t('Template search failed'), description: e.message, variant: 'destructive' });
    }
    setSmartBusy(false);
  };

  // Role fit for the smart results (when this role has a scoring model).
  useEffect(() => {
    if (!activeModelId || !smartResults || smartResults.length === 0) return;
    supabase.rpc('recruiter_score_candidates', { p_model_id: activeModelId, p_candidates: smartResults.map((c) => c.id).slice(0, 50) })
      .then(({ data }) => {
        const m: Record<string, number> = {};
        (data as any[] | null)?.forEach((x) => { m[x.candidate_id] = x.fit; });
        setFitMap((cur) => ({ ...cur, ...m }));
      });
  }, [smartResults, activeModelId, supabase]);

  const runSemantic = async () => {
    const text = semanticText.trim();
    if (text.length < 3) { setSemanticHash(null); setSemanticMap({}); return; }
    setSemanticBusy(true);
    const hash = await embedQuery(supabase, text);
    setSemanticBusy(false);
    if (!hash) { toast({ title: t('Meaning search is unavailable right now'), variant: 'destructive' }); return; }
    setSemanticHash(hash);
    setSortBy('semantic_desc');
  };

  // Score the visible candidates by meaning against the description.
  useEffect(() => {
    if (!semanticHash || candidates.length === 0) { setSemanticMap({}); return; }
    let cancelled = false;
    (async () => {
      const ids = candidates.map((c) => c.id).slice(0, 50);
      await ensureEmbeddings(supabase, ids);
      const { data } = await supabase.rpc('recruiter_semantic_scores', { p_hash: semanticHash, p_candidates: ids });
      if (cancelled) return;
      const m: Record<string, number> = {};
      (data as any[] | null)?.forEach((r) => { m[r.candidate_id] = semanticPercent(Number(r.similarity)); });
      setSemanticMap(m);
    })();
    return () => { cancelled = true; };
  }, [semanticHash, candidates, supabase]);

  // Score the visible candidates with that model.
  useEffect(() => {
    if (!activeModelId || candidates.length === 0) { setFitMap({}); return; }
    supabase.rpc('recruiter_score_candidates', { p_model_id: activeModelId, p_candidates: candidates.map((c) => c.id).slice(0, 50) })
      .then(({ data }) => {
        const m: Record<string, number> = {};
        (data as any[] | null)?.forEach((r) => { m[r.candidate_id] = r.fit; });
        setFitMap(m);
      });
  }, [activeModelId, candidates, supabase]);

  // Reset page on filter change
  useEffect(() => {
    setCurrentPage(1);
    setVisible(10);
  }, [debouncedFilters, sortBy]);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    const runSearch = async () => {
      setLoading(true);

      // Prepare params for the RPC
      const searchParams = {
        p_query: debouncedFilters.searchQuery.trim() || '',
        p_skills: debouncedFilters.skills.trim()
          ? debouncedFilters.skills
              .split(',')
              .map(s => s.trim())
              .filter(s => s)
          : [],
        p_job_title: debouncedFilters.jobTitle.trim() || '',
        p_company: debouncedFilters.company.trim() || '',
        p_school: debouncedFilters.school.trim() || '',
        p_location: debouncedFilters.location.trim() || '',
        p_industry: debouncedFilters.industry.trim() || '',
        p_languages: debouncedFilters.languages.trim()
          ? debouncedFilters.languages.split(',').map(s => s.trim()).filter(s => s)
          : [],
        p_min_experience: debouncedFilters.minExperience ? parseInt(debouncedFilters.minExperience, 10) : null,
        p_max_experience: debouncedFilters.maxExperience ? parseInt(debouncedFilters.maxExperience, 10) : null,
        p_graduation_year: debouncedFilters.graduationYear ? parseInt(debouncedFilters.graduationYear, 10) : null,
        p_is_veteran: debouncedFilters.isVeteran === '' || debouncedFilters.isVeteran === 'any' ? null : debouncedFilters.isVeteran === 'true',
        p_open_to_work: debouncedFilters.openToWork === '' || debouncedFilters.openToWork === 'any' ? null : debouncedFilters.openToWork,
        p_assessed_only: debouncedFilters.assessedOnly === 'true',
      };

      let query = supabase.rpc('search_candidates_advanced', searchParams, { count: 'exact' });
      const minTrust = debouncedFilters.minTrustScore ? parseInt(debouncedFilters.minTrustScore, 10) : 0;
      if (minTrust > 0) query = query.gte('trust_score', minTrust);

      if (sortBy === 'score_desc') {
        query = query.order('trust_score', { ascending: false });
      } else if (sortBy === 'score_asc') {
        query = query.order('trust_score', { ascending: true });
      }

      const { data, error, count } = await query.range((currentPage - 1) * candidatesPerPage, currentPage * candidatesPerPage - 1);
      if (cancelled) return; // a newer search has started

      if (error) {
        console.error('Error fetching candidates:', error);
        setCandidates([]);
        setTotalCandidates(0);
      } else {
        setCandidates(data || []);
        setTotalCandidates(count || 0);
      }
      setLoading(false);
    };

    // Smart search: only search when there are terms, a meaning description, or "best matches".
    const hasTerms = Object.values(debouncedFilters).some(v => v && v !== 'any');
    if (hasTerms || showBest || semanticHash) {
      runSearch();
    } else {
      setCandidates([]);
      setTotalCandidates(0);
      setLoading(false);
    }
    return () => { cancelled = true; };
  }, [debouncedFilters, supabase, sortBy, currentPage, showBest, semanticHash]);

  const totalPages = Math.ceil(totalCandidates / candidatesPerPage);

  const handleSaveSearch = async () => {
    if (!selectedProjectId || !Object.values(filters).some(v => v.trim() !== '')) {
      toast({
        title: t('Cannot Save Search'),
        description: t('Please select a project and enter a search query.'),
        variant: 'destructive',
      });
      return;
    }

    const searchName = prompt(t('Enter a name for this search:'));
    if (!searchName || !searchName.trim()) return;

    const { error } = await supabase.from('saved_searches').insert({
      name: searchName,
      project_id: selectedProjectId,
      recruiter_id: user?.id,
      query_params: { ...filters, sortBy }, // Save all filters
    });

    if (error) {
      toast({ title: t('Error saving search'), description: t(error.message), variant: 'destructive' });
    } else {
      toast({ title: t('Search Saved!'), description: t('"{searchName}" has been saved to your project.', { searchName }) });
      // Refetch saved searches for the project
      const { data } = await supabase.from('saved_searches').select('*').eq('project_id', selectedProjectId);
      setSavedSearches(data || []);
    }
  };

  const handleLoadSearch = (searchId: string) => {
    const searchToLoad = savedSearches.find(s => s.id.toString() === searchId);
    if (searchToLoad) {
      const { sortBy, ...loadedFilters } = searchToLoad.query_params as any;
      // Reset all filters then apply the loaded ones
      setFilters({ ...initialFilters, ...loadedFilters });
      setSortBy(searchToLoad.query_params.sortBy);
    }
  };

  const handleFilterChange = (field: keyof SearchFilters, value: string) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  return (
    <RecruiterDashboardLayout>
      <PageHeader title={t('Candidate search')} />

      <div className="mb-6 space-y-5 rounded-md bg-card p-5 shadow-card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>{t('Project')}</Label>
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger><SelectValue placeholder={t('Select a project to work on')} /></SelectTrigger>
              <SelectContent>
                {projects.map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t('Saved searches')}</Label>
            <Select onValueChange={handleLoadSearch} disabled={!selectedProjectId || savedSearches.length === 0}>
              <SelectTrigger><SelectValue placeholder={t('Load a saved search')} /></SelectTrigger>
              <SelectContent>
                {savedSearches.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex-grow space-y-2">
            <Label htmlFor="main-search">{t('Keywords (AND and OR work)')}</Label>
            <Input
              id="main-search"
              placeholder={t('e.g., \'React\' & (\'Node\' | \'NestJS\') & !\'Angular\'')}
              value={filters.searchQuery}
              onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={() => { setFilters(initialFilters); setShowBest(false); setSmartResults(null); setSmartCriteria(null); setSmartText(''); }} variant="outline">{t('Clear all')}</Button>
            <Button onClick={handleSaveSearch} disabled={!selectedProjectId}><Save className="me-2 h-4 w-4" /> {t('Save')}</Button>
          </div>
        </div>

        <div className="space-y-2 border-t pt-5">
          <Label htmlFor="smart-q">{t('Smart search: describe who you need')}</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="smart-q" value={smartText} onChange={(e) => setSmartText(e.target.value)}
              placeholder={t('e.g. Senior React developer in Algeria, 3+ years, open to remote')}
              onKeyDown={(e) => { if (e.key === 'Enter') runSmart(); }} />
            <Button onClick={runSmart} disabled={smartBusy || smartText.trim().length < 3}>{smartBusy ? t('Searching…') : t('Find candidates')}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('Understands skills, location, years and remote work, then shows only the strongest matches and why.')}</p>
          <div className="flex flex-wrap items-center gap-2 border-t pt-2">
            <span className="text-sm font-medium">{t('Role templates:')}</span>
            {ROLE_TEMPLATES.map((tpl) => (
              <Button key={tpl.id} size="sm" variant="outline" title={t(tpl.blurb)} disabled={smartBusy} onClick={() => runTemplate(tpl)}>{t(tpl.label)}</Button>
            ))}
            <span className="flex items-center gap-2"><Label htmlFor="tpl-lang" className="text-sm">{t('Required language')}</Label>
            <select id="tpl-lang" className="field" value={tplLang} onChange={(e) => setTplLang(e.target.value)}>
              {TEMPLATE_LANGUAGES.map((l) => <option key={l} value={l}>{t(l)}</option>)}
            </select></span>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={smartAssessedOnly} onChange={(e) => setSmartAssessedOnly(e.target.checked)} /> {t('Assessed by a partner only')}</label>
          </div>
        </div>

        <div className="space-y-2 border-t pt-5">
          <Label htmlFor="semantic-q">{t('Describe the ideal candidate (matched by meaning)')}</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="semantic-q" value={semanticText} onChange={(e) => setSemanticText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') runSemantic(); }}
              placeholder={t('e.g. built payment APIs for a fintech, backend, reliability-minded')} />
            <Button onClick={runSemantic} disabled={semanticBusy}>{semanticBusy ? t('Matching…') : t('Match by meaning')}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('Ranks the candidates on this page by how close their headline, bio, skills and job titles are in meaning. English only for now.')}</p>
        </div>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="advanced-filters">
            <AccordionTrigger>
              <span className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4" /> {t('More filters')}</span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 pt-4">
                <div className="space-y-2"><Label>{t('Skills (comma-separated)')}</Label><Input placeholder={t('React, Node.js, Python')} value={filters.skills} onChange={e => handleFilterChange('skills', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Job Title')}</Label><Input placeholder={t('Software Engineer')} value={filters.jobTitle} onChange={e => handleFilterChange('jobTitle', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Company')}</Label><Input placeholder={t('Acme Inc.')} value={filters.company} onChange={e => handleFilterChange('company', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('School')}</Label><Input placeholder="MIT" value={filters.school} onChange={e => handleFilterChange('school', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Location')}</Label><Input placeholder={t('New York, NY')} value={filters.location} onChange={e => handleFilterChange('location', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Industry')}</Label><Input placeholder={t('SaaS, Fintech')} value={filters.industry} onChange={e => handleFilterChange('industry', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Languages (comma-separated)')}</Label><Input placeholder={t('English, Spanish')} value={filters.languages} onChange={e => handleFilterChange('languages', e.target.value)} /></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.assessedOnly === 'true'} onChange={e => handleFilterChange('assessedOnly', e.target.checked ? 'true' : '')} /> {t('Assessed by a partner only')}</label>
                <div className="space-y-2"><Label>{t('Min Years Experience')}</Label><Input type="number" placeholder="e.g., 5" value={filters.minExperience} onChange={e => handleFilterChange('minExperience', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Max Years Experience')}</Label><Input type="number" placeholder="e.g., 10" value={filters.maxExperience} onChange={e => handleFilterChange('maxExperience', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Min Trust Score')}</Label><Input type="number" min={0} max={1000} placeholder="e.g., 400" value={filters.minTrustScore} onChange={e => handleFilterChange('minTrustScore', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Graduation Year')}</Label><Input type="number" placeholder="e.g., 2020" value={filters.graduationYear} onChange={e => handleFilterChange('graduationYear', e.target.value)} /></div>
                <div className="space-y-2"><Label>{t('Open to Work')}</Label>
                  <Select value={filters.openToWork} onValueChange={(v) => handleFilterChange('openToWork', v)}>
                    <SelectTrigger><SelectValue placeholder={t('Any')} /></SelectTrigger> 
                    <SelectContent>
                      <SelectItem value="any">{t('Any')}</SelectItem>
                      <SelectItem value="on-site">{t('On-site')}</SelectItem>
                      <SelectItem value="remote">{t('Remote')}</SelectItem>
                      <SelectItem value="hybrid">{t('Hybrid')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>{t('Military Veteran')}</Label>
                  <Select value={filters.isVeteran} onValueChange={(v) => handleFilterChange('isVeteran', v)}>
                    <SelectTrigger><SelectValue placeholder={t('Any')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">{t('Any')}</SelectItem>
                      <SelectItem value="true">{t('Yes')}</SelectItem>
                      <SelectItem value="false">{t('No')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>{t('Sort By')}</Label>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger><SelectValue placeholder={t('Sort by')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="relevance">{t('Relevance')}</SelectItem>
                      <SelectItem value="score_desc">{t('Score: High to Low')}</SelectItem>
                      <SelectItem value="score_asc">{t('Score: Low to High')}</SelectItem>
                      {activeModelId && <SelectItem value="fit_desc">{t('Role fit: High to Low')}</SelectItem>}
                      {semanticHash && <SelectItem value="semantic_desc">{t('Meaning match: High to Low')}</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      {smartResults ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{t('Strong matches: {n}. You asked for:', { n: smartResults.length })}</span>
            {smartCriteria && [
              ...(smartCriteria.skills || []), ...(smartCriteria.keywords || []).filter((k: string) => !(smartCriteria.skills || []).includes(k)),
              ...(smartCriteria.locations || []),
              ...(smartCriteria.min_years != null || smartCriteria.max_years != null ? [t('Years: {range}', { range: `\u2066${smartCriteria.min_years ?? 0}${smartCriteria.max_years != null ? '-' + smartCriteria.max_years : '+'}\u2069` })] : []),
              ...(smartCriteria.open_to_work ? [label(smartCriteria.open_to_work)] : []), ...(smartCriteria.languages || []),
            ].map((c: string) => <span key={c} className="rounded-full bg-muted px-2 py-0.5">{c}</span>)}
            <Button size="sm" variant="ghost" onClick={() => { setSmartResults(null); setSmartCriteria(null); }}><X className="me-1 h-3 w-3" /> {t('Close')}</Button>
          </div>
          {smartNote && <p className="text-xs text-muted-foreground">{t(smartNote)}</p>}
          {smartResults.length === 0 && <p>{t('No candidate reaches the match threshold. Try fewer or broader requirements.')}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {smartResults.slice(0, visible).map((c) => (
              <CandidateCard
                key={c.id}
                candidate={c}
                relevance={c.relevance}
                reasons={c.reasons}
                fit={fitMap[c.id] ?? null}
                verdict={selectedProjectId ? verdicts[c.id] ?? null : undefined}
                onVerdict={selectedProjectId ? (v) => giveVerdict(c.id, v) : undefined}
              />
            ))}
          </div>
          {smartResults.length > visible && <Button variant="outline" onClick={() => setVisible((v) => v + 10)}>{t('Show more ({n} left)', { n: smartResults.length - visible })}</Button>}
        </div>
      ) : loading ? (
        <p>{t('Loading…')}</p>
      ) : candidates.length > 0 ? (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...candidates].sort((a, b) =>
            sortBy === 'fit_desc' ? (fitMap[b.id] ?? -1) - (fitMap[a.id] ?? -1)
            : sortBy === 'semantic_desc' ? (semanticMap[b.id] ?? -1) - (semanticMap[a.id] ?? -1) : 0).slice(0, visible).map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              reasons={candidate.assessed && candidate.assessed.length ? candidate.assessed.map((a) => t('Assessed: {skill}', { skill: a })) : undefined}
              fit={fitMap[candidate.id] ?? null}
              semantic={semanticMap[candidate.id] ?? null}
              verdict={selectedProjectId ? verdicts[candidate.id] ?? null : undefined}
              onVerdict={selectedProjectId ? (v) => giveVerdict(candidate.id, v) : undefined}
            />
          ))}
        </div>
        {candidates.length > visible && <Button className="mt-4" variant="outline" onClick={() => setVisible((v) => v + 10)}>{t('Show more ({n} left)', { n: candidates.length - visible })}</Button>}
        {(candidates.length <= visible || currentPage > 1) && <Pager page={currentPage} pages={totalPages} onPage={(page) => { setCurrentPage(page); setVisible(10); window.scrollTo({ top: 0 }); }} />}
        </>
      ) : Object.values(debouncedFilters).some(v => typeof v === 'string' && v.length > 0) ? (
        <p>{t('No candidates found.')}</p>
      ) : (
        <div className="space-y-3">
          <p>{t('Type keywords, describe the ideal candidate, or let the role model pick the best matches.')}</p>
          {activeModelId
            ? <Button onClick={() => { setShowBest(true); setSortBy('fit_desc'); }}>{t('Show best matches for this role')}</Button>
            : <p className="text-sm text-muted-foreground">{t('Build a scoring model for this role in Scoring to rank candidates by fit.')}</p>}
        </div>
      )}
    </RecruiterDashboardLayout>
  );
};

export default CandidateSearchPage;
