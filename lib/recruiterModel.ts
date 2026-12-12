// Builds a recruiter scoring model (the JSON the database engine evaluates) from a starter
// template plus the role's requirements and the recruiter's block priorities.

export type Priority = 'off' | 'low' | 'normal' | 'high';
export const PRIORITY_FACTOR: Record<Priority, number> = { off: 0, low: 0.5, normal: 1, high: 1.5 };

export interface RoleRequirements {
  skills: string[];
  preferredSkills: string[];
  minYears: string;
  maxYears: string;
  locations: string[];
  industries: string[];
  keywords: string[];
  openToWork: boolean;
  // Free-text ideal-candidate description, matched by meaning (embeddings) rather than by words.
  roleDescription: string;
  // GitHub: languages the candidate should ship in public repos, and words expected in repo names/descriptions/topics.
  githubLanguages: string[];
  repoKeywords: string[];
}

export const EMPTY_REQUIREMENTS: RoleRequirements = {
  skills: [], preferredSkills: [], minYears: '', maxYears: '', locations: [], industries: [], keywords: [], openToWork: false, roleDescription: '', githubLanguages: [], repoKeywords: [],
};

export const splitList = (s: string): string[] =>
  s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 25);

const round1 = (n: number) => Math.round(n * 10) / 10;
// Block maxima round DOWN so their sum can never end up above 1000 (the database rejects that).
const floor1 = (n: number) => Math.floor(n * 10 + 1e-9) / 10;

export function roleFitBlock(r: RoleRequirements) {
  const signals: any[] = [];
  if (r.skills.length) signals.push({ k: 'skills_match', w: 200, cap: 200, args: { skills: r.skills }, tip: 'Match more of the required skills' });
  if (r.preferredSkills.length) signals.push({ k: 'preferred_skills_match', w: 80, cap: 80, args: { skills: r.preferredSkills } });
  if (r.minYears || r.maxYears) {
    signals.push({ k: 'years_in_range', w: 100, c: 'binary', args: { min: r.minYears ? parseInt(r.minYears, 10) : 0, max: r.maxYears ? parseInt(r.maxYears, 10) : 100 } });
  }
  if (r.locations.length) signals.push({ k: 'location_match', w: 60, c: 'binary', args: { locations: r.locations } });
  if (r.industries.length) signals.push({ k: 'industry_match', w: 40, c: 'binary', args: { industries: r.industries } });
  if (r.keywords.length) signals.push({ k: 'keyword_match', w: 100, cap: 100, args: { keywords: r.keywords } });
  if (r.roleDescription.trim().length >= 20) {
    signals.push({ k: 'semantic_match', w: 150, cap: 150, args: { query: r.roleDescription.trim().slice(0, 1000) }, tip: 'Profile text closer to the role description' });
  }
  if (r.githubLanguages.length) signals.push({ k: 'github_language_match', w: 80, cap: 80, args: { languages: r.githubLanguages }, tip: 'Ship more of the required languages in public repos' });
  if (r.repoKeywords.length) signals.push({ k: 'github_repo_keyword_match', w: 60, cap: 60, args: { keywords: r.repoKeywords } });
  if (r.githubLanguages.length || r.repoKeywords.length) {
    // Repository quality: recent maintenance and the best project's reach (log curve so one strong repo counts).
    signals.push({ k: 'github_active_repos', w: 10, cap: 40, tip: 'Keep public repos maintained' });
    signals.push({ k: 'github_top_repo_stars', w: 25, c: 'log', cap: 100, tip: 'Build a public project others use' });
  }
  if (r.openToWork) signals.push({ k: 'open_to_work_flag', w: 40, c: 'binary' });
  if (!signals.length) return null;
  const max = signals.reduce((n, s) => n + (s.cap ?? s.w), 0);
  return { label: 'Role fit', max, signals };
}

export function buildModel(base: any, req: RoleRequirements, priorities: Record<string, Priority>) {
  const blocks: Record<string, any> = {};
  const src = JSON.parse(JSON.stringify(base?.blocks || {}));
  const fit = roleFitBlock(req);
  if (fit) src.role_fit = fit;

  for (const [key, block] of Object.entries<any>(src)) {
    const f = PRIORITY_FACTOR[priorities[key] ?? (key === 'role_fit' ? 'high' : 'normal')];
    if (f === 0) continue;
    blocks[key] = {
      ...block,
      max: block.max * f,
      base: block.base != null ? block.base * f : undefined,
      signals: block.signals.map((s: any) => ({
        ...s,
        w: s.w * f,
        cap: s.cap != null ? s.cap * f : undefined,
      })),
    };
  }
  // Normalise so the model is scored out of 1000.
  const sum = Object.values<any>(blocks).reduce((n, b) => n + b.max, 0) || 1;
  const k = 1000 / sum;
  for (const b of Object.values<any>(blocks)) {
    b.max = floor1(b.max * k);
    if (b.base != null) b.base = round1(b.base * k);
    b.signals = b.signals.map((s: any) => ({
      ...s,
      w: round1(s.w * k),
      cap: s.cap != null ? round1(s.cap * k) : undefined,
    }));
  }
  return {
    model: 'recruiter',
    cap_unverified: 1000,
    badges: { authority: 800, highly_trusted: 600, trusted: 400, contributor: 200 },
    blocks,
  };
}
