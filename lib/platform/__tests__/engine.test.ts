import { describe, expect, it } from '@jest/globals';
import { candidateFit, checkRules, diversify, impactRatios, jobFit, nextSkills, offerBlockers, panelSummary, relatedExperience, skillFit, skillState, staffingGap, teamGaps, testLevel, trainingMethod, trainingPriority, trainingReturn, type EvidenceRow, type Requirement, type States , safeRatios } from '../engine';

const NOW = Date.parse('2027-01-01T00:00:00Z');
const ago = (months: number) => new Date(NOW - months * 30.4375 * 86400000).toISOString();
const proof = (source: EvidenceRow['source'], strength: number, level: number, months = 0, extra = {}): EvidenceRow => ({ source, strength, level, observed_at: ago(months), ...extra });

describe('skill level and confidence', () => {
  it('matches the worked example in the design', () => {
    expect(skillState([proof('self', 0.1, 4), proof('partner', 0.8, 2, 12), proof('manager', 0.6, 2, 6)], 24, NOW)).toMatchObject({ level: 2.17, confidence: 0.7, conflict: false });
  });
  it('gives a claim nobody checked very little confidence', () => { expect(skillState([proof('self', 0.1, 5)], 24, NOW)!.confidence).toBeCloseTo(0.17); });
  it('limits what many endorsements can do together', () => {
    const many = skillState(Array.from({ length: 50 }, () => proof('endorsement', 0.15, 5)), 24, NOW)!;
    expect(many.confidence).toBeLessThan(0.4);
  });
  it('ignores expired and withdrawn proof, and has no answer without proof', () => {
    expect(skillState([proof('assessment', 1, 5, 3, { expires_at: ago(1) }), proof('partner', 0.8, 5, 1, { status: 'withdrawn' })], 24, NOW)).toBeNull();
  });
  it('asks for a review when two strong sources disagree', () => { expect(skillState([proof('assessment', 1, 2), proof('partner', 0.8, 4)], 24, NOW)!.conflict).toBe(true); });
});

const needs: Requirement[] = [[5, 4], [4, 3], [3, 3], [2, 2]].map(([importance, min_level], i) => ({ skill_id: `s${i}`, importance, min_level, must_have: i < 2 }));
const known: States = new Map([['s0', { level: 4, confidence: 0.8 }], ['s1', { level: 3.5, confidence: 0.55 }], ['s2', { level: 2.17, confidence: 0.7 }]]);
describe('fit', () => {
  it('matches the worked example in the design', () => {
    const fit = skillFit(needs, known);
    expect([Math.round(fit.low * 100), Math.round(fit.high * 100), Math.round((fit.low + fit.high) * 50)]).toEqual([55, 96, 75]); // exact middle 75.49; the document shows 76 because it averages the rounded ends
    expect(fit.checks[0].skill_id).toBe('s3');
  });
  it('narrows the range after a test', () => {
    const fit = skillFit(needs, new Map(known).set('s3', { level: 2, confidence: 0.67 }));
    expect([Math.round(fit.low * 100), Math.round(fit.high * 100), Math.round((fit.low + fit.high) * 50)]).toEqual([65, 96, 80]);
  });
  it('gives part of the credit for a similar skill and says so', () => {
    const fit = skillFit([needs[0]], new Map([['x', { level: 4, confidence: 0.8 }]]), new Map([['s0', [{ skill_id: 'x', weight: 0.7 }]]]));
    expect(fit.lines[0]).toMatchObject({ through: 'x' }); expect(fit.low).toBeLessThan(0.8);
    expect(offerBlockers(fit.lines)).toEqual(['s0']);
  });
  it('blocks an offer until must-have skills are checked', () => { expect(offerBlockers(skillFit(needs, known).lines)).toEqual(['s1']); });
  it('does not let an old guess block someone who passed the test', () => {
    const level = skillState([proof('assessment', 1, 4), proof('self', 0.1, 3)], 60, NOW)!;
    const need: Requirement = { skill_id: 's', min_level: 4, importance: 5, must_have: true };
    expect(level.level).toBe(3.91); expect(offerBlockers(skillFit([need], new Map([['s', level]])).lines)).toEqual([]);
    expect(offerBlockers(skillFit([need], new Map([['s', { level: 3.7, confidence: 0.9 }]])).lines)).toEqual(['s']);
  });
  it('joins skills, experience and what the person wants', () => {
    const fit = jobFit(needs, known, new Map(), 1, 0.25);
    expect(fit.middle).toBeCloseTo(0.8 * 75.5 + 20, 0); expect(fit.mutual).toBeLessThan(fit.middle);
    expect(jobFit(needs, known, new Map(), null, null).high).toBeGreaterThan(fit.high - 1);
  });
  it('does not count the same months twice', () => {
    const job = { title: 'Customer support agent', seniority_level: 'senior' };
    const row = { title: 'Support agent', start_date: ago(12), end_date: null };
    expect(relatedExperience([row, row], job, NOW)).toBeCloseTo(0.2, 1); expect(relatedExperience([], job, NOW)).toBeNull();
    expect(relatedExperience([{ ...row, title: 'Chef' }], job, NOW)).toBe(0);
  });
  it('asks instead of guessing when a rule has no answer', () => {
    expect(checkRules({ work_country: 'DZ', shifts: ['night'] }, { work_countries: ['dz'] }).map((r) => r.answer)).toEqual(['yes', 'ask']);
    expect(candidateFit({ location: 'Oran' }, {})).toBeNull(); expect(candidateFit({ location: 'Oran, Algeria' }, { places: ['Oran'] })).toBe(1);
  });
});

describe('suggestions', () => {
  it('keeps one employer from filling the list', () => { expect(diversify(['a', 'a', 'a', 'a', 'b'].map((employer, id) => ({ employer, id }))).map((x) => x.id)).toEqual([0, 1, 2, 4, 3]); });
  it('finds the skill that opens the most jobs', () => {
    const need = (skill_id: string, importance: number): Requirement => ({ skill_id, importance, min_level: 2, must_have: false });
    const jobs = [{ id: 1, requirements: [need('a', 3), need('b', 3)] }, { id: 2, requirements: [need('a', 3), need('c', 3)] }];
    expect(nextSkills(jobs, new Map([['b', { level: 3, confidence: 1 }], ['c', { level: 3, confidence: 1 }]]))[0]).toMatchObject({ skill_id: 'a', jobs: [1, 2] });
  });
});

describe('tests and interviews', () => {
  const items = [1, 1, 1, 2, 2, 2, 3, 3, 3].map((level, i) => ({ id: `q${i}`, level, answer: 0 }));
  const right = (...ids: number[]) => Object.fromEntries(ids.map((i) => [`q${i}`, 0]));
  it('does not skip a failed level', () => {
    expect(testLevel(items, right(0, 1, 3, 4, 6, 7)).level).toBe(3); expect(testLevel(items, right(0, 1, 6, 7, 8)).level).toBe(1);
    expect(testLevel(items, {}).level).toBe(0); expect(testLevel(items, right(0, 1, 3, 4, 6, 7), 2).level).toBe(2);
  });
  it('points out where assessors differ', () => {
    expect(panelSummary(['a', 'b'], [{ a: { score: 2 }, b: { score: 3 } }, { a: { score: 4 }, b: { score: 4 } }]).map((r) => [r.mean, r.discuss])).toEqual([[3, true], [3.5, false]]);
  });
});

describe('training needs', () => {
  it('matches the worked example in the design', () => {
    expect([trainingPriority(5, 1.5, 5, 1.5), trainingPriority(8, 0.8, 3, 1), trainingPriority(10, 0.5, 2, 1)].map(Math.round)).toEqual([56, 19, 10]);
  });
  it('keeps unchecked people apart and never trains for another cause', () => {
    const gaps = teamGaps(['p', 'q', 'r'].map((person_id) => ({ person_id, skill_id: 's', min_level: 4, importance: 3 })), new Map([['p', new Map([['s', { level: 2, confidence: 0.8 }]])], ['q', new Map([['s', { level: 1, confidence: 0.17 }]])]]));
    expect(gaps[0]).toMatchObject({ people: 1, avg_gap: 2, unknown_people: 2, person_ids: ['p'] });
    expect([trainingMethod(0.4, 'skill'), trainingMethod(1, 'skill'), trainingMethod(2, 'skill'), trainingMethod(2, 'tools')]).toEqual(['practice', 'coaching', 'programme', 'fix_work']);
    expect(trainingReturn(150, 100)).toBe(0.5); expect(trainingReturn(10, 0)).toBeNull();
  });
  it('counts who is still missing', () => { expect(staffingGap({ needed: 10, expected_leavers: 2, train: 1, move: 1, hire: 0, contract: 0 }, 8)).toEqual({ missing: 4, planned: 2, open: 2 }); });
});

describe('fairness', () => {
  it('asks for a review under 0.80 and stays quiet on small groups', () => {
    const rows = impactRatios([{ group: 'a', applied: 100, advanced: 50 }, { group: 'b', applied: 100, advanced: 30 }, { group: 'c', applied: 6, advanced: 0 }]);
    expect(rows.map((r) => r.state)).toEqual(['ok', 'review', 'not_enough']);
  });
});

describe('limits on weak proof and small numbers', () => {
  const at = new Date().toISOString(); const row = (source: any, strength: number) => ({ level: 5, source, strength, observed_at: at });
  it('repeating weak claims never proves a skill', () => {
    const many = (source: any, strength: number) => Array.from({ length: 50 }, () => row(source, strength));
    expect(skillState(many('self', 0.1))!.confidence).toBeCloseTo(0.17, 2);
    expect(skillState(many('partner', 0.2))!.confidence).toBeCloseTo(0.29, 2);
    expect(skillState([...many('self', 0.1), ...many('partner', 0.2), ...many('endorsement', 0.15)])!.confidence).toBeLessThan(0.6);
    expect(skillState([row('assessment', 1), ...many('self', 0.1)])!.confidence).toBeGreaterThan(0.6);
  });
  it('rounds fairness totals but keeps the exact signal', () => {
    const [a, b, c] = safeRatios([{ group: 'a', applied: 52, advanced: 26 }, { group: 'b', applied: 51, advanced: 20 }, { group: 'c', applied: 12, advanced: 3 }]);
    expect(a).toMatchObject({ applied: 50, advanced: 25, ratio: 1, state: 'ok' });
    expect(b).toMatchObject({ applied: 50, advanced: 20, ratio: 0.75, state: 'review' });
    expect(c).toMatchObject({ applied: null, advanced: null, rate: null });
  });
});
