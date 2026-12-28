// The calculations of the proof network. Pure functions, like lib/platform/engine.ts: same input, same answer.

const round = (n: number, places = 2) => Math.round(n * 10 ** places + 1e-9) / 10 ** places;

// ---------------------------------------------------------------- tests that are hard to pass on
export type PoolItem = { id: string; level: number; shown: number };
/**
 * Picks the questions for one person. Every level gets its share. Questions the person already had come last,
 * then questions that have been shown too often, so a leaked question is used less and less.
 */
export function drawItems(pool: PoolItem[], count: number | null, options: { seen?: Set<string>; maxShown?: number; random?: () => number } = {}): string[] {
  const { seen = new Set<string>(), maxShown = Infinity, random = Math.random } = options;
  const levels = [...new Set(pool.map((item) => item.level))].sort((a, b) => a - b);
  if (!count || count >= pool.length) return [...pool].sort((a, b) => a.level - b.level).map((item) => item.id);
  const queues = levels.map((level) => pool.filter((item) => item.level === level)
    .map((item) => ({ item, key: [seen.has(item.id) ? 1 : 0, item.shown >= maxShown ? 1 : 0, Math.floor(item.shown / 10), random()] }))
    .sort((a, b) => a.key.map((value, i) => value - b.key[i]).find((difference) => difference) || 0).map((entry) => entry.item));
  const picked: PoolItem[] = [];
  while (picked.length < count) for (const queue of queues) { const next = queue.shift(); if (next && picked.length < count) picked.push(next); }
  return picked.sort((a, b) => a.level - b.level).map((item) => item.id);
}
/** What a result is worth at most. Nobody watching means less, and a fixed list of questions at home means less again. */
export function resultStrength(kind: string, supervised: boolean, drawn: number, pool: number): number {
  if (kind === 'portfolio') return 0.4;
  if (kind === 'work_sample') return supervised ? 0.9 : 0.6;
  return supervised ? 1 : pool >= drawn * 2 ? 0.5 : 0.4;
}

// ---------------------------------------------------------------- questions that work badly
export const MIN_ANSWERS = 30;
/** One answer by one person. `rest` is their share of right answers on the other questions of the same test. */
export type Answer = { choice: number | null; right: boolean; rest: number };
export type Flag = 'not_enough' | 'too_easy' | 'too_hard' | 'unclear' | 'check_key';
const share = (rows: Answer[]) => (rows.length ? rows.filter((row) => row.right).length / rows.length : 0);
/** Compares strong and weak people on one question. A good question is answered better by people who do well elsewhere. */
export function itemQuality(answers: Answer[], minimum = MIN_ANSWERS): { answers: number; right: number | null; separation: number | null; flags: Flag[] } {
  if (answers.length < minimum) return { answers: answers.length, right: null, separation: null, flags: ['not_enough'] };
  const sorted = [...answers].sort((a, b) => a.rest - b.rest); const third = Math.floor(sorted.length / 3);
  const weak = sorted.slice(0, third); const strong = sorted.slice(-third);
  const right = share(answers); const separation = share(strong) - share(weak); const flags: Flag[] = [];
  const wrong = new Map<number, number>();
  for (const row of strong) if (!row.right && row.choice !== null) wrong.set(row.choice, (wrong.get(row.choice) || 0) + 1);
  if (Math.max(0, ...wrong.values()) > strong.filter((row) => row.right).length) flags.push('check_key');
  if (right > 0.95) flags.push('too_easy'); else if (right < 0.2) flags.push('too_hard');
  if (right <= 0.95 && separation < 0.1 && !flags.includes('check_key')) flags.push('unclear');
  return { answers: answers.length, right: round(right), separation: round(separation), flags };
}
/**
 * The same question in two languages, for people who are equally good at the rest of the test (Mantel-Haenszel).
 * Only a large difference that is unlikely to be chance is reported. Positive: easier in the first language.
 */
export function languageGap(a: Answer[], b: Answer[], minimum = MIN_ANSWERS): { gap: number | null; unfair: boolean } {
  if (a.length < minimum || b.length < minimum) return { gap: null, unfair: false };
  const band = (row: Answer) => Math.min(3, Math.floor(row.rest * 4));
  let top = 0; let bottom = 0; let seen = 0; let expected = 0; let variance = 0;
  for (let i = 0; i < 4; i += 1) {
    const first = a.filter((row) => band(row) === i); const second = b.filter((row) => band(row) === i); const all = first.length + second.length;
    if (!first.length || !second.length) continue;
    const r1 = first.filter((row) => row.right).length; const r2 = second.filter((row) => row.right).length; const right = r1 + r2; const wrong = all - right;
    top += (r1 * (second.length - r2)) / all; bottom += ((first.length - r1) * r2) / all;
    seen += r1; expected += (first.length * right) / all; variance += (first.length * second.length * right * wrong) / (all * all * Math.max(1, all - 1));
  }
  if (!variance) return { gap: null, unfair: false };
  const gap = 2.35 * Math.log((top + 0.5) / (bottom + 0.5)); // the scale test makers use; 1.5 or more is a large difference
  const chance = Math.max(0, Math.abs(seen - expected) - 0.5) ** 2 / variance; // over 3.84: under 5% likely to be luck
  return { gap: round(gap), unfair: Math.abs(gap) >= 1.5 && chance > 3.84 };
}

// ---------------------------------------------------------------- groups that nobody can be recognised in
export const MIN_GROUP = 10;
/** Group size rounded down to five; hidden below ten. */
export const groupSize = (people: number): number | null => (people < MIN_GROUP ? null : Math.floor(people / 5) * 5);
/** A share rounded to 5%. "Nobody" and "everybody" would say something about each person, so they become "under 10%" and "over 90%". */
export function groupShare(part: number, whole: number): { value: number; bound: 'under' | 'over' | null } | null {
  if (whole < MIN_GROUP) return null;
  const value = Math.round((part / whole) * 20) * 5;
  return value < 10 ? { value: 10, bound: 'under' } : value > 90 ? { value: 90, bound: 'over' } : { value, bound: null };
}
export type ResultRow = { skill_id: string | null; people: number; applied: number; interviewed: number; hired: number; asked_90: number; kept_90: number };
export const publicResults = (rows: ResultRow[]) => rows.map((row) => ({
  skill_id: row.skill_id, people: groupSize(Number(row.people)), applied: groupShare(Number(row.applied), Number(row.people)),
  interviewed: groupShare(Number(row.interviewed), Number(row.people)), hired: groupShare(Number(row.hired), Number(row.people)), kept_90: groupShare(Number(row.kept_90), Number(row.asked_90)),
})).filter((row) => row.people !== null);

/** A share about an employer is shown from five cases, so one person's story is not public. */
export const factShare = (part: number, whole: number, minimum = 5): number | null => (whole >= minimum ? Math.round((part / whole) * 100) : null);

// ---------------------------------------------------------------- proofs
export type Proof = { id: string; skill_id: string; level: number; source: string; strength: number; status?: string; expires_at?: string | null; issuer_org_id?: number | null };
export const isLive = (proof: Pick<Proof, 'status' | 'expires_at'>, now = Date.now()) => (proof.status ?? 'active') === 'active' && !(proof.expires_at && Date.parse(proof.expires_at) <= now);
export const STRONG_SOURCES = ['assessment', 'work_sample', 'partner', 'interview', 'manager'];
/** Good enough to stand in for a new test or to become a badge: checked by someone else, and still valid. */
export const isStrong = (proof: Proof, now = Date.now()) => isLive(proof, now) && Number(proof.strength) >= 0.6 && STRONG_SOURCES.includes(proof.source);
/** An employer accepts a proof only when it was made somewhere else. Its own test is not a proof it accepted. */
export const isOutside = (proof: Proof, orgId: number | null) => proof.issuer_org_id == null || Number(proof.issuer_org_id) !== Number(orgId);
