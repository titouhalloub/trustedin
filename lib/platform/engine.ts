// The calculations of the employment platform. Pure functions: the same input always gives the same answer,
// so any score can be rebuilt and explained later. AI never sets a number here.

export type Source = 'assessment' | 'work_sample' | 'partner' | 'interview' | 'manager' | 'certificate' | 'portfolio' | 'endorsement' | 'self';
/** How much each kind of proof counts. Same values as evidence_strength() in the database. */
export const STRENGTH: Record<Source, number> = {
  assessment: 1, work_sample: 0.9, partner: 0.8, interview: 0.7, manager: 0.6, certificate: 0.4, portfolio: 0.4, endorsement: 0.15, self: 0.1,
};
/** A test taken at home proves less than one taken under supervision. */
export const UNSUPERVISED_TEST = 0.5;
const K = 0.5;
const ENDORSEMENT_CAP = 0.3;
/** Repeating a weak claim adds nothing: all own claims together, and all proof from unapproved organizations together, have a limit. */
const OWN_CAP = 0.1; const UNAPPROVED_CAP = 0.2;
const MONTH = 30.4375 * 86400000;

export type EvidenceRow = { id?: string; level: number; source: Source; strength: number; observed_at: string; expires_at?: string | null; status?: string };
export type SkillState = { level: number; confidence: number; conflict: boolean; parts: { id?: string; source: Source; level: number; weight: number; share: number }[] };

const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const round = (n: number, places = 2) => Math.round(n * 10 ** places + 1e-9) / 10 ** places;

/** Level = weighted mean of all proof. Confidence grows with the total weight and never reaches 1. */
export function skillState(rows: EvidenceRow[], halfLifeMonths = 36, now = Date.now()): SkillState | null {
  const live = rows.filter((row) => (row.status ?? 'active') === 'active' && !(row.expires_at && Date.parse(row.expires_at) <= now));
  const weighted = live.map((row) => {
    const age = Math.max(0, now - Date.parse(row.observed_at)) / MONTH;
    return { row, weight: Number(row.strength) * 0.5 ** (age / halfLifeMonths) };
  });
  const limit = (group: typeof weighted, cap: number) => { const sum = group.reduce((total, x) => total + x.weight, 0); if (sum > cap) for (const x of group) x.weight *= cap / sum; };
  limit(weighted.filter((x) => x.row.source === 'endorsement'), ENDORSEMENT_CAP);
  limit(weighted.filter((x) => x.row.source === 'self'), OWN_CAP);
  limit(weighted.filter((x) => x.row.source !== 'endorsement' && x.row.source !== 'self' && Number(x.row.strength) <= UNAPPROVED_CAP), UNAPPROVED_CAP);
  const total = weighted.reduce((sum, x) => sum + x.weight, 0);
  if (total <= 0) return null;
  const strong = weighted.filter((x) => Number(x.row.strength) >= 0.6).map((x) => Number(x.row.level));
  return {
    level: round(weighted.reduce((sum, x) => sum + x.weight * Number(x.row.level), 0) / total),
    confidence: round(total / (total + K)),
    conflict: strong.length > 1 && Math.max(...strong) - Math.min(...strong) >= 2,
    parts: weighted.map((x) => ({ id: x.row.id, source: x.row.source, level: Number(x.row.level), weight: round(x.weight, 3), share: round(x.weight / total) })).sort((a, b) => b.weight - a.weight),
  };
}

// ---------------------------------------------------------------- matching
export type Requirement = { skill_id: string; min_level: number; importance: number; must_have: boolean; reason?: string | null };
export type States = Map<string, Pick<SkillState, 'level' | 'confidence'> & { conflict?: boolean }>;
/** For a skill, the approved similar skills that give part of the credit. */
export type Similar = Map<string, { skill_id: string; weight: number }[]>;
export type SkillLine = {
  skill_id: string; needed: number; level: number | null; confidence: number; low: number; high: number; importance: number; must_have: boolean;
  through?: string; verdict: 'meets' | 'close' | 'below' | 'unknown';
};
export type OpenCheck = { skill_id: string; value: number; must_have: boolean };

/** Levels are estimates, so a quarter of a level below the need still counts as meeting it. The fit itself is not rounded up. */
const meets = (level: number, needed: number) => level >= needed - 0.25;

export function skillFit(requirements: Requirement[], states: States, similar: Similar = new Map()) {
  const lines: SkillLine[] = requirements.map((need) => {
    let state = states.get(need.skill_id); let through: string | undefined;
    if (!state) {
      for (const other of similar.get(need.skill_id) || []) {
        const known = states.get(other.skill_id); if (!known) continue;
        const candidate = { level: known.level * other.weight, confidence: known.confidence * other.weight };
        if (!state || candidate.level * candidate.confidence > state.level * state.confidence) { state = candidate; through = other.skill_id; }
      }
    }
    const confidence = state?.confidence ?? 0;
    const met = state ? clamp(state.level / Number(need.min_level)) : 0;
    const low = confidence * met;
    return {
      skill_id: need.skill_id, needed: Number(need.min_level), level: state ? round(state.level) : null, confidence, low, high: low + 1 - confidence,
      importance: need.importance, must_have: need.must_have, through,
      verdict: confidence < 0.3 ? 'unknown' : state && meets(state.level, Number(need.min_level)) ? 'meets' : met >= 0.75 ? 'close' : 'below',
    };
  });
  const total = lines.reduce((sum, line) => sum + line.importance, 0) || 1;
  const mean = (key: 'low' | 'high') => lines.reduce((sum, line) => sum + line.importance * line[key], 0) / total;
  const checks: OpenCheck[] = lines.map((line) => ({ skill_id: line.skill_id, value: round(line.importance * (1 - line.confidence)), must_have: line.must_have }))
    .filter((check) => check.value >= 0.5).sort((a, b) => b.value - a.value);
  return { low: mean('low'), high: mean('high'), lines, checks };
}

/** Must-have skills need at least 60% confidence and the needed level before an offer. */
export const offerBlockers = (lines: SkillLine[]) => lines.filter((line) => line.must_have && (line.confidence < 0.6 || line.through || !meets(line.level ?? 0, line.needed))).map((line) => line.skill_id);

const words = (text?: string | null) => new Set((text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}+#]+/u).filter((word) => word.length > 2));
const WANTED_YEARS: Record<string, number> = { junior: 1, 'mid-level': 2, senior: 5, lead: 6, director: 8 };
/** Share of the related experience a job usually asks for, or null when the member has not listed any work. */
export function relatedExperience(history: { title?: string | null; start_date?: string | null; end_date?: string | null }[], job: { title: string; seniority_level?: string | null }, now = Date.now()): number | null {
  if (!history.length) return null;
  const wanted = words(job.title);
  const spans = history.filter((row) => [...words(row.title)].some((word) => wanted.has(word))).map((row) => {
    const from = Date.parse(row.start_date || ''); const to = row.end_date ? Date.parse(row.end_date) : now;
    return Number.isFinite(from) && to > from ? [from, to] : null;
  }).filter((span): span is [number, number] => !!span).sort((a, b) => a[0] - b[0]);
  // Two jobs at the same time do not count twice.
  let years = 0; let last = -Infinity;
  for (const [from, to] of spans) { years += Math.max(0, to - Math.max(from, last)); last = Math.max(last, to); }
  return round(clamp(years / (365.25 * 86400000) / (WANTED_YEARS[job.seniority_level || ''] ?? 2)));
}

export type Rules = { work_country?: string; licence?: string; shifts?: string[]; places?: string[]; remote?: boolean };
export type Preferences = {
  places?: string[]; remote?: string; work_types?: string[]; shifts?: string[]; work_countries?: string[]; licences?: string[];
  min_pay?: number | null; pay_currency?: string | null; pay_period?: string | null; available_from?: string | null; early_career?: boolean;
};
export type RuleAnswer = { rule: 'work_country' | 'licence' | 'shifts' | 'places'; value: string; answer: 'yes' | 'no' | 'ask' };
const has = (list: string[] | undefined, value: string) => !!list?.some((item) => item.trim().toLowerCase() === value.trim().toLowerCase());
/** Fixed rules are shown as yes, no or ask. They never reject anyone on their own. */
export function checkRules(rules: Rules, me: Preferences | null): RuleAnswer[] {
  const answer = (known: string[] | undefined, wanted: string[]): RuleAnswer['answer'] => !known?.length ? 'ask' : wanted.some((value) => has(known, value)) ? 'yes' : 'no';
  const out: RuleAnswer[] = [];
  if (rules.work_country) out.push({ rule: 'work_country', value: rules.work_country, answer: answer(me?.work_countries, [rules.work_country]) });
  if (rules.licence) out.push({ rule: 'licence', value: rules.licence, answer: answer(me?.licences, [rules.licence]) });
  if (rules.shifts?.length) out.push({ rule: 'shifts', value: rules.shifts.join(', '), answer: answer(me?.shifts, rules.shifts) });
  if (rules.places?.length && !rules.remote) out.push({ rule: 'places', value: rules.places.join(', '), answer: answer(me?.places, rules.places) });
  return out;
}

export type JobFacts = { location?: string | null; employment_type?: string | null; salary_min?: number | null; salary_max?: number | null; salary_currency?: string | null; salary_type?: string | null; fixed_rules?: Rules | null };
/** How well the job suits the person, from what they said they want. Null when they have said nothing that can be compared. */
export function candidateFit(job: JobFacts, me: Preferences | null): number | null {
  if (!me) return null;
  const points: number[] = []; const rules = job.fixed_rules || {};
  if (me.places?.length && job.location) points.push(rules.remote || me.places.some((place) => job.location!.toLowerCase().includes(place.toLowerCase())) ? 1 : 0);
  if (me.remote && me.remote !== 'any') points.push(rules.remote ? (me.remote === 'remote' ? 1 : 0.5) : me.remote === 'remote' ? 0 : 1);
  if (me.work_types?.length && job.employment_type) points.push(has(me.work_types, job.employment_type) ? 1 : 0);
  if (me.shifts?.length && rules.shifts?.length) points.push(rules.shifts.some((shift) => has(me.shifts, shift)) ? 1 : 0);
  const pay = job.salary_max || job.salary_min;
  if (me.min_pay && pay && me.pay_currency?.toUpperCase() === job.salary_currency?.toUpperCase() && me.pay_period === job.salary_type) points.push(clamp(pay / me.min_pay));
  return points.length ? points.reduce((sum, n) => sum + n, 0) / points.length : null;
}

export type Fit = { low: number; high: number; middle: number; candidate: number | null; mutual: number; lines: SkillLine[]; checks: OpenCheck[]; experience: number | null };
/** Fit in percent: 80% skills and 20% related experience, always as a range. */
export function jobFit(requirements: Requirement[], states: States, similar: Similar, experience: number | null, candidate: number | null): Fit {
  const skills = skillFit(requirements, states, similar);
  const low = 100 * (0.8 * skills.low + 0.2 * (experience ?? 0));
  const high = 100 * (0.8 * skills.high + 0.2 * (experience ?? 1));
  const middle = (low + high) / 2;
  return {
    low: round(low), high: round(high), middle: round(middle), candidate: candidate === null ? null : round(100 * candidate),
    mutual: round(candidate === null ? middle : Math.sqrt(middle * 100 * candidate)), lines: skills.lines, checks: skills.checks, experience,
  };
}

// ---------------------------------------------------------------- suggestions
/** Never more than a few jobs from one employer near the top, without changing anyone's fit. */
export function diversify<T extends { employer: string }>(sorted: T[], max = 3): T[] {
  const seen = new Map<string, number>(); const first: T[] = []; const later: T[] = [];
  for (const item of sorted) { const n = (seen.get(item.employer) || 0) + 1; seen.set(item.employer, n); (n <= max ? first : later).push(item); }
  return [...first, ...later];
}
/** Which single skill would bring the most jobs within reach, for the least learning. */
export function nextSkills(jobs: { id: number; requirements: Requirement[] }[], states: States, threshold = 0.7) {
  const reach = (requirements: Requirement[], known: States) => {
    const total = requirements.reduce((sum, need) => sum + need.importance, 0) || 1;
    return requirements.reduce((sum, need) => sum + need.importance * clamp((known.get(need.skill_id)?.level ?? 0) / Number(need.min_level)), 0) / total;
  };
  const found = new Map<string, { skill_id: string; target: number; jobs: number[]; effort: number }>();
  for (const job of jobs) {
    if (reach(job.requirements, states) >= threshold) continue;
    for (const need of job.requirements) {
      const now = states.get(need.skill_id)?.level ?? 0; if (now >= need.min_level) continue;
      const after: States = new Map(states); after.set(need.skill_id, { level: Number(need.min_level), confidence: 1 });
      if (reach(job.requirements, after) < threshold) continue;
      const entry = found.get(need.skill_id) || { skill_id: need.skill_id, target: 0, jobs: [], effort: 0 };
      entry.target = Math.max(entry.target, Number(need.min_level)); entry.jobs.push(job.id); entry.effort = Math.max(0.5, entry.target - now);
      found.set(need.skill_id, entry);
    }
  }
  return [...found.values()].map((entry) => ({ ...entry, score: round(entry.jobs.length / entry.effort) })).sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- tests and interviews
export type Item = { id: string; level: number; answer: number };
/** The highest level where at least 60% of the answers are right, with no failed level below it. */
export function testLevel(items: Item[], answers: Record<string, number>, maxLevel = 5) {
  const levels = [...new Set(items.map((item) => item.level))].sort((a, b) => a - b);
  let level = 0; let stopped = false;
  const byLevel = levels.map((value) => {
    const group = items.filter((item) => item.level === value); const right = group.filter((item) => answers[item.id] === item.answer).length;
    if (right / group.length >= 0.6 && !stopped) level = value; else stopped = true;
    return { level: value, right, of: group.length };
  });
  return { level: Math.min(level, maxLevel), right: byLevel.reduce((sum, row) => sum + row.right, 0), of: items.length, byLevel };
}
export type Ratings = Record<string, { score: number; note?: string }>;
/** Mean score for each question, and the ones the assessors must talk about because they differ by two points or more. */
export function panelSummary(questionIds: string[], cards: Ratings[]) {
  return questionIds.map((id) => {
    const scores = cards.map((card) => card[id]?.score).filter((score): score is number => Number.isFinite(score));
    return { id, scores, mean: scores.length ? round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null, discuss: scores.length > 1 && Math.max(...scores) - Math.min(...scores) >= 2 };
  });
}

// ---------------------------------------------------------------- training needs
export type Need = { person_id: string; skill_id: string; min_level: number; importance: number };
export type Gap = { skill_id: string; people: number; person_ids: string[]; avg_gap: number; importance: number; unknown_people: number };
/** People without good proof are counted apart: check them first, do not send them on a course. */
export function teamGaps(needs: Need[], states: Map<string, States>): Gap[] {
  const out = new Map<string, Gap & { sum: number }>();
  for (const need of needs) {
    const row = out.get(need.skill_id) || { skill_id: need.skill_id, people: 0, person_ids: [], avg_gap: 0, importance: 0, unknown_people: 0, sum: 0 };
    out.set(need.skill_id, row); row.importance = Math.max(row.importance, need.importance);
    const state = states.get(need.person_id)?.get(need.skill_id);
    if (!state || state.confidence < 0.3) { row.unknown_people += 1; continue; }
    const gap = Math.max(0, Number(need.min_level) - state.level);
    if (gap > 0) { row.people += 1; row.person_ids.push(need.person_id); row.sum += gap; }
  }
  return [...out.values()].map(({ sum, ...row }) => ({ ...row, avg_gap: row.people ? round(sum / row.people) : 0 })).filter((row) => row.people || row.unknown_people);
}
export const trainingPriority = (people: number, avgGap: number, importance: number, urgency: number) => round(people * avgGap * importance * urgency, 1);
/** Training only fixes a missing skill. Any other cause needs a change at work. */
export function trainingMethod(avgGap: number, cause: string): 'practice' | 'coaching' | 'programme' | 'fix_work' {
  if (!['skill', 'unchecked'].includes(cause)) return 'fix_work';
  return avgGap < 0.5 ? 'practice' : avgGap <= 1.5 ? 'coaching' : 'programme';
}
export const trainingReturn = (benefit: number, cost: number) => (cost > 0 ? round((benefit - cost) / cost) : null);

/** People to find for a role, and how much of that is already covered. */
export function staffingGap(plan: { needed: number; expected_leavers: number; train: number; move: number; hire: number; contract: number }, current: number) {
  const missing = Math.max(0, plan.needed - (current - plan.expected_leavers));
  const planned = plan.train + plan.move + plan.hire + plan.contract;
  return { missing, planned, open: Math.max(0, missing - planned) };
}

// ---------------------------------------------------------------- fairness
export type GroupCount = { group: string; applied: number; advanced: number };
/** Each group's rate against the highest one. Under 0.80 asks for a review. It is a signal, not proof of bias. */
export function impactRatios(groups: GroupCount[], minimum = 30) {
  const enough = groups.filter((g) => g.applied >= minimum);
  const best = Math.max(0, ...enough.map((g) => g.advanced / g.applied));
  return groups.map((g) => {
    if (g.applied < minimum || enough.length < 2 || !best) return { ...g, rate: null, ratio: null, state: 'not_enough' as const };
    const rate = g.advanced / g.applied; const ratio = round(rate / best);
    return { ...g, rate: round(rate), ratio, state: ratio < 0.8 ? 'review' as const : 'ok' as const };
  });
}
/** What an employer sees: whether to look closer comes from the exact numbers, the numbers themselves are rounded so one person cannot be picked out. */
export function safeRatios(groups: GroupCount[]) {
  const five = (n: number) => Math.round(n / 5) * 5; const step = (n: number | null) => (n === null ? null : round(Math.floor(n * 20 + 1e-9) / 20));
  return impactRatios(groups).map((g) => (g.state === 'not_enough' ? { ...g, applied: null, advanced: null } : { ...g, applied: five(g.applied), advanced: five(g.advanced), rate: step(g.rate), ratio: step(g.ratio) }));
}
