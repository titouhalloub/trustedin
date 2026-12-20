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
      toast({ title: 'Smart search failed', description: e.message, variant: 'destructive' });
    }
    setSmartBusy(false);
  };

  // Ready-made role search (BPO templates): the chosen language is required and weighs heavily.
  const runTemplate = async (tpl: RoleTemplate) => {
    setSmartBusy(true); setSmartNote(`${tpl.label}, ${tplLang} required`); setVisible(10); setSmartText('');
    try {
      const criteria = { ...templateCriteria(tpl, tplLang), ...(smartAssessedOnly ? { require_assessed: true } : {}) };
      setSmartCriteria(criteria);
      const { data, error } = await supabase.rpc('smart_search_candidates', { p_criteria: criteria, p_limit: 50, p_min: 30 });
      if (error) throw new Error(error.message);
      setSmartResults(data || []);
    } catch (e: any) {
      toast({ title: 'Template search failed', description: e.message, variant: 'destructive' });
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
    if (!hash) { toast({ title: 'Meaning search is unavailable right now', variant: 'destructive' }); return; }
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

    const runSearch = async () => {
      setLoading(true);

      console.log('[DEBUG] Debounced Filters:', debouncedFilters);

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

      console.log('[DEBUG] RPC Parameters:', searchParams);

      let query = supabase.rpc('search_candidates_advanced', searchParams);
      const minTrust = debouncedFilters.minTrustScore ? parseInt(debouncedFilters.minTrustScore, 10) : 0;
      if (minTrust > 0) query = query.gte('trust_score', minTrust);

      // --- NEW SORTING LOGIC ---
      if (sortBy === 'score_desc') {
        query = query.order('trust_score', { ascending: false });
      } else if (sortBy === 'score_asc') {
        query = query.order('trust_score', { ascending: true });
      }
      // --- END OF NEW SORTING LOGIC ---

      const { data, error, count } = await query.range((currentPage - 1) * candidatesPerPage, currentPage * candidatesPerPage - 1);

      console.log('[DEBUG] RPC Response:', { data, error });

      if (error) {
        console.error('Error fetching candidates:', error);
        setCandidates([]);
        setTotalCandidates(0);
      } else {
        setCandidates(data || []);
        // The count from RPC with range might not be total. A separate count query is better.
        const { count: totalCount } = await supabase.rpc('search_candidates_advanced', searchParams, { count: 'exact', head: true });
        setTotalCandidates(totalCount || 0);
      }
      setLoading(false);
    };

    // Smart search: only search when there are terms, a meaning description, or "best matches".
    const hasTerms = Object.values(debouncedFilters).some(v => v && v !== 'any');
    if (hasTerms || showBest || semanticHash) {
      runSearch();
    } else {
      setCandidates([]);
    }
  }, [debouncedFilters, supabase, sortBy, currentPage, showBest, semanticHash]);

  const totalPages = Math.ceil(totalCandidates / candidatesPerPage);

  const handleSaveSearch = async () => {
    if (!selectedProjectId || !Object.values(filters).some(v => v.trim() !== '')) {
      toast({
        title: 'Cannot Save Search',
        description: 'Please select a project and enter a search query.',
        variant: 'destructive',
      });
      return;
    }

    const searchName = prompt('Enter a name for this search:');
    if (!searchName || !searchName.trim()) return;

    const { error } = await supabase.from('saved_searches').insert({
      name: searchName,
      project_id: selectedProjectId,
      recruiter_id: user?.id,
      query_params: { ...filters, sortBy }, // Save all filters
    });

    if (error) {
      toast({ title: 'Error saving search', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Search Saved!', description: `"${searchName}" has been saved to your project.` });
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
      <h1 className="text-2xl font-bold mb-4">Search Candidates</h1>

      <div className="space-y-4 mb-6 p-4 border rounded-lg bg-card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Project</Label>
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger><SelectValue placeholder="Select a project to work on" /></SelectTrigger>
              <SelectContent>
                {projects.map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Saved Searches</Label>
            <Select onValueChange={handleLoadSearch} disabled={!selectedProjectId || savedSearches.length === 0}>
              <SelectTrigger><SelectValue placeholder="Load a saved search" /></SelectTrigger>
              <SelectContent>
                {savedSearches.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-grow space-y-2">
            <Label htmlFor="main-search">Keyword Search (Supports AND, OR, &)</Label>
            <Input
              id="main-search"
              placeholder="e.g., 'React' & ('Node' | 'NestJS') & !'Angular'"
              value={filters.searchQuery}
              onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={() => { setFilters(initialFilters); setShowBest(false); setSmartResults(null); setSmartCriteria(null); setSmartText(''); }} variant="outline">Clear All</Button>
            <Button onClick={handleSaveSearch} disabled={!selectedProjectId}><Save className="mr-2 h-4 w-4" /> Save</Button>
          </div>
        </div>

        <div className="mb-4 space-y-2 rounded-md border bg-background p-3">
          <Label htmlFor="smart-q">Smart search: describe who you need</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="smart-q" value={smartText} onChange={(e) => setSmartText(e.target.value)}
              placeholder="e.g. Senior React developer in Algeria, 3+ years, open to remote"
              onKeyDown={(e) => { if (e.key === 'Enter') runSmart(); }} />
            <Button onClick={runSmart} disabled={smartBusy || smartText.trim().length < 3}>{smartBusy ? 'Searching...' : 'Find candidates'}</Button>
          </div>
          <p className="text-xs text-muted-foreground">Understands skills, location, years and remote work, then shows only the strongest matches and why.</p>
          <div className="flex flex-wrap items-center gap-2 border-t pt-2">
            <span className="text-sm font-medium">Role templates:</span>
            {ROLE_TEMPLATES.map((tpl) => (
              <Button key={tpl.id} size="sm" variant="outline" title={tpl.blurb} disabled={smartBusy} onClick={() => runTemplate(tpl)}>{tpl.label}</Button>
            ))}
            <Label htmlFor="tpl-lang" className="ml-2 text-sm">Required language</Label>
            <select id="tpl-lang" className="rounded border px-2 py-1 text-sm" value={tplLang} onChange={(e) => setTplLang(e.target.value)}>
              {TEMPLATE_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <label className="ml-2 flex items-center gap-1 text-sm"><input type="checkbox" checked={smartAssessedOnly} onChange={(e) => setSmartAssessedOnly(e.target.checked)} /> Assessed by a partner only</label>
          </div>
        </div>

        <div className="mb-4 space-y-2 rounded-md border bg-background p-3">
          <Label htmlFor="semantic-q">Describe the ideal candidate (matched by meaning)</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="semantic-q" value={semanticText} onChange={(e) => setSemanticText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') runSemantic(); }}
              placeholder="e.g. built payment APIs for a fintech, backend, reliability-minded" />
            <Button onClick={runSemantic} disabled={semanticBusy}>{semanticBusy ? 'Matching...' : 'Match by meaning'}</Button>
          </div>
          <p className="text-xs text-muted-foreground">Ranks the candidates on this page by how close their headline, bio, skills and job titles are in meaning. English only for now.</p>
        </div>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="advanced-filters">
            <AccordionTrigger>
              <span className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4" /> Advanced Search Filters</span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 pt-4">
                <div className="space-y-2"><Label>Skills (comma-separated)</Label><Input placeholder="React, Node.js, Python" value={filters.skills} onChange={e => handleFilterChange('skills', e.target.value)} /></div>
                <div className="space-y-2"><Label>Job Title</Label><Input placeholder="Software Engineer" value={filters.jobTitle} onChange={e => handleFilterChange('jobTitle', e.target.value)} /></div>
                <div className="space-y-2"><Label>Company</Label><Input placeholder="Acme Inc." value={filters.company} onChange={e => handleFilterChange('company', e.target.value)} /></div>
                <div className="space-y-2"><Label>School</Label><Input placeholder="MIT" value={filters.school} onChange={e => handleFilterChange('school', e.target.value)} /></div>
                <div className="space-y-2"><Label>Location</Label><Input placeholder="New York, NY" value={filters.location} onChange={e => handleFilterChange('location', e.target.value)} /></div>
                <div className="space-y-2"><Label>Industry</Label><Input placeholder="SaaS, Fintech" value={filters.industry} onChange={e => handleFilterChange('industry', e.target.value)} /></div>
                <div className="space-y-2"><Label>Languages (comma-separated)</Label><Input placeholder="English, Spanish" value={filters.languages} onChange={e => handleFilterChange('languages', e.target.value)} /></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.assessedOnly === 'true'} onChange={e => handleFilterChange('assessedOnly', e.target.checked ? 'true' : '')} /> Assessed by a partner only</label>
                <div className="space-y-2"><Label>Min Years Experience</Label><Input type="number" placeholder="e.g., 5" value={filters.minExperience} onChange={e => handleFilterChange('minExperience', e.target.value)} /></div>
                <div className="space-y-2"><Label>Max Years Experience</Label><Input type="number" placeholder="e.g., 10" value={filters.maxExperience} onChange={e => handleFilterChange('maxExperience', e.target.value)} /></div>
                <div className="space-y-2"><Label>Min Trust Score</Label><Input type="number" min={0} max={1000} placeholder="e.g., 400" value={filters.minTrustScore} onChange={e => handleFilterChange('minTrustScore', e.target.value)} /></div>
                <div className="space-y-2"><Label>Graduation Year</Label><Input type="number" placeholder="e.g., 2020" value={filters.graduationYear} onChange={e => handleFilterChange('graduationYear', e.target.value)} /></div>
                <div className="space-y-2"><Label>Open to Work</Label>
                  <Select value={filters.openToWork} onValueChange={(v) => handleFilterChange('openToWork', v)}>
                    <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger> 
                    <SelectContent>
                      <SelectItem value="any">Any</SelectItem>
                      <SelectItem value="on-site">On-site</SelectItem>
                      <SelectItem value="remote">Remote</SelectItem>
                      <SelectItem value="hybrid">Hybrid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Military Veteran</Label>
                  <Select value={filters.isVeteran} onValueChange={(v) => handleFilterChange('isVeteran', v)}>
                    <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">Any</SelectItem>
                      <SelectItem value="true">Yes</SelectItem>
                      <SelectItem value="false">No</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Sort By</Label>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger><SelectValue placeholder="Sort by" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="relevance">Relevance</SelectItem>
                      <SelectItem value="score_desc">Score: High to Low</SelectItem>
                      <SelectItem value="score_asc">Score: Low to High</SelectItem>
                      {activeModelId && <SelectItem value="fit_desc">Role fit: High to Low</SelectItem>}
                      {semanticHash && <SelectItem value="semantic_desc">Meaning match: High to Low</SelectItem>}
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
            <span className="font-medium">{smartResults.length === 0 ? 'No strong matches' : `${smartResults.length} strong match${smartResults.length === 1 ? '' : 'es'}`} for:</span>
            {smartCriteria && [
              ...(smartCriteria.skills || []), ...(smartCriteria.keywords || []).filter((k: string) => !(smartCriteria.skills || []).includes(k)),
              ...(smartCriteria.locations || []),
              ...(smartCriteria.min_years != null || smartCriteria.max_years != null ? [`${smartCriteria.min_years ?? 0}${smartCriteria.max_years != null ? '-' + smartCriteria.max_years : '+'} years`] : []),
              ...(smartCriteria.open_to_work ? [smartCriteria.open_to_work] : []), ...(smartCriteria.languages || []),
            ].map((c: string) => <span key={c} className="rounded-full bg-muted px-2 py-0.5">{c}</span>)}
            <Button size="sm" variant="ghost" onClick={() => { setSmartResults(null); setSmartCriteria(null); }}><X className="mr-1 h-3 w-3" /> Close</Button>
          </div>
          {smartNote && <p className="text-xs text-muted-foreground">{smartNote}</p>}
          {smartResults.length === 0 && <p>No candidate reaches the match threshold. Try fewer or broader requirements.</p>}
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
          {smartResults.length > visible && <Button variant="outline" onClick={() => setVisible((v) => v + 10)}>Show more ({smartResults.length - visible} left)</Button>}
        </div>
      ) : loading ? (
        <p>Loading...</p>
      ) : candidates.length > 0 ? (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...candidates].sort((a, b) =>
            sortBy === 'fit_desc' ? (fitMap[b.id] ?? -1) - (fitMap[a.id] ?? -1)
            : sortBy === 'semantic_desc' ? (semanticMap[b.id] ?? -1) - (semanticMap[a.id] ?? -1) : 0).slice(0, visible).map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              reasons={candidate.assessed && candidate.assessed.length ? candidate.assessed.map((a) => `Assessed: ${a}`) : undefined}
              fit={fitMap[candidate.id] ?? null}
              semantic={semanticMap[candidate.id] ?? null}
              verdict={selectedProjectId ? verdicts[candidate.id] ?? null : undefined}
              onVerdict={selectedProjectId ? (v) => giveVerdict(candidate.id, v) : undefined}
            />
          ))}
        </div>
        {candidates.length > visible && <Button className="mt-4" variant="outline" onClick={() => setVisible((v) => v + 10)}>Show more ({candidates.length - visible} left)</Button>}
        </>
      ) : Object.values(debouncedFilters).some(v => typeof v === 'string' && v.length > 0) ? (
        <p>No candidates found.</p>
      ) : (
        <div className="space-y-3">
          <p>Type keywords, describe the ideal candidate, or let the role model pick the best matches.</p>
          {activeModelId
            ? <Button onClick={() => { setShowBest(true); setSortBy('fit_desc'); }}>Show best matches for this role</Button>
            : <p className="text-sm text-muted-foreground">Build a scoring model for this role in Scoring to rank candidates by fit.</p>}
        </div>
      )}
    </RecruiterDashboardLayout>
  );
};

export default CandidateSearchPage;
