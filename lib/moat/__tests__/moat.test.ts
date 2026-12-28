import { createHash, createPublicKey, generateKeyPairSync, verify } from 'crypto';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { hasText, LABELS, translate } from '../i18n';
import { badgeCredential, badgeJwt, publicKey, signingKey, statusBits, statusJwt } from '../badge';
import { drawItems, factShare, groupShare, groupSize, isOutside, isStrong, itemQuality, languageGap, publicResults, resultStrength, type Answer } from '../rules';

const pool = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, level: (i % 3) + 1, shown: 0 }));
describe('drawing questions', () => {
  it('gives every level its share and nobody the whole pool', () => {
    const drawn = drawItems(pool, 9); const levels = drawn.map((id) => pool.find((item) => item.id === id)!.level);
    expect(new Set(drawn).size).toBe(9); expect([1, 2, 3].map((level) => levels.filter((l) => l === level).length)).toEqual([3, 3, 3]);
    expect(levels).toEqual([...levels].sort());
  });
  it('avoids questions the person had before, then worn-out ones', () => {
    const seen = new Set(drawItems(pool, 9)); expect(drawItems(pool, 9, { seen }).some((id) => seen.has(id))).toBe(false);
    const worn = pool.map((item, i) => ({ ...item, shown: i < 15 ? 200 : 199 })); expect(drawItems(worn, 9, { maxShown: 200 }).every((id) => Number(id.slice(1)) >= 15)).toBe(true);
  });
  it('still works when the pool is small or uneven', () => {
    expect(drawItems(pool.slice(0, 4), 9)).toHaveLength(4); expect(drawItems(pool, null)).toHaveLength(30);
    expect(drawItems([...pool.slice(0, 1), ...pool.filter((item) => item.level === 2)], 6)).toHaveLength(6);
  });
  it('counts a test at home for less', () => {
    expect(resultStrength('language', true, 10, 10)).toBe(1); expect(resultStrength('language', false, 10, 20)).toBe(0.5); expect(resultStrength('language', false, 10, 19)).toBe(0.4);
    expect(resultStrength('work_sample', false, 0, 0)).toBe(0.6); expect(resultStrength('portfolio', true, 0, 0)).toBe(0.4);
  });
});

const people = (n: number, right: (rest: number, i: number) => boolean, choice = 1): Answer[] => Array.from({ length: n }, (_, i) => { const rest = i / n; const ok = right(rest, i); return { rest, right: ok, choice: ok ? 0 : choice }; });
describe('question quality', () => {
  it('says nothing from a few answers', () => expect(itemQuality(people(29, () => true)).flags).toEqual(['not_enough']));
  it('accepts a question that strong people answer better', () => expect(itemQuality(people(60, (rest) => rest > 0.4)).flags).toEqual([]));
  it('finds too easy, too hard, unclear and wrongly keyed questions', () => {
    expect(itemQuality(people(60, () => true)).flags).toEqual(['too_easy']);
    expect(itemQuality(people(60, (_, i) => i % 10 === 0).map((row, i) => ({ ...row, choice: row.right ? 0 : 1 + (i % 9) }))).flags).toContain('too_hard');
    expect(itemQuality(people(60, (_, i) => i % 3 > 0)).flags).toEqual(['unclear']);
    expect(itemQuality(people(60, (rest) => rest < 0.5)).flags).toEqual(['check_key']);
  });
  it('compares languages between equally good people only', () => {
    const fair = people(120, (rest) => rest > 0.5); expect(languageGap(fair, fair).unfair).toBe(false);
    // The second group is weaker overall, but just as good at this question for its level: that is not unfair.
    const model = (rest: number, i: number) => (i * 7) % 10 < 2 + rest * 7; const strong = Array.from({ length: 200 }, (_, i) => ({ rest: 0.4 + (i / 200) * 0.6 })); const weaker = Array.from({ length: 200 }, (_, i) => ({ rest: (i / 200) * 0.6 }));
    const make = (rows: { rest: number }[], shift = 0): Answer[] => rows.map((row, i) => { const right = model(row.rest - shift, i); return { ...row, right, choice: right ? 0 : 1 }; });
    expect(languageGap(make(strong), make(weaker)).unfair).toBe(false);
    const hard = languageGap(make(strong), make(strong, 0.6)); expect(hard.unfair).toBe(true); expect(hard.gap).toBeGreaterThan(1.5);
    expect(languageGap(make(strong, 0.6), make(strong)).gap).toBeLessThan(-1.5);
    expect(languageGap(fair.slice(0, 20), fair).gap).toBeNull();
  });
});

describe('groups', () => {
  it('hides small groups and never says nobody or everybody', () => {
    expect(groupSize(9)).toBeNull(); expect(groupSize(14)).toBe(10); expect(groupShare(5, 9)).toBeNull();
    expect(groupShare(0, 20)).toEqual({ value: 10, bound: 'under' }); expect(groupShare(20, 20)).toEqual({ value: 90, bound: 'over' }); expect(groupShare(7, 20)).toEqual({ value: 35, bound: null });
    const row = { skill_id: null, people: 12, applied: 6, interviewed: 3, hired: 2, asked_90: 2, kept_90: 2 };
    expect(publicResults([row, { ...row, skill_id: 'x', people: 4 }])).toEqual([expect.objectContaining({ skill_id: null, people: 10, kept_90: null })]);
    expect(factShare(4, 4)).toBeNull(); expect(factShare(3, 5)).toBe(60);
  });
});

describe('proofs an employer can accept', () => {
  const proof = { id: 'a', skill_id: 's', level: 4, source: 'partner', strength: 0.8, issuer_org_id: 2 };
  it('must be strong, live and from somewhere else', () => {
    expect(isStrong(proof)).toBe(true); expect(isStrong({ ...proof, expires_at: '2020-01-01' })).toBe(false); expect(isStrong({ ...proof, status: 'withdrawn' })).toBe(false);
    expect(isStrong({ ...proof, strength: 0.2 })).toBe(false); expect(isStrong({ ...proof, source: 'self', strength: 1 })).toBe(false);
    expect(isOutside(proof, 2)).toBe(false); expect(isOutside(proof, 1)).toBe(true); expect(isOutside({ ...proof, issuer_org_id: null }, 1)).toBe(true);
  });
});

describe('badges', () => {
  const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string; const key = signingKey(pem)!; const base = 'https://example.test';
  const facts = { id: '00000000-0000-4000-8000-000000000001', index: 9, salt: 'abc', email: ' Lina@Example.test', name: 'Lina', skill: { id: '00000000-0000-4000-8000-000000000002', name: 'French' }, level: 4, source: 'partner', issuer: 'School', observed_at: '2028-01-02T03:04:05.678Z', expires_at: '2030-01-02T00:00:00Z' };
  const read = (jwt: string) => { const [head, body, signature] = jwt.split('.'); return { head: JSON.parse(Buffer.from(head, 'base64url').toString()), body: JSON.parse(Buffer.from(body, 'base64url').toString()), ok: verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: publicKey(key, base) as any, format: 'jwk' }), Buffer.from(signature, 'base64url')) }; };
  it('can be checked with the public key, and the numbers match the credential', () => {
    const { head, body, ok } = read(badgeJwt(facts, key, base));
    expect(ok).toBe(true); expect(head).toEqual({ alg: 'RS256', typ: 'JWT', kid: `${base}/api/badges/key` });
    expect(body.iss).toBe(body.issuer.id); expect(body.jti).toBe(body.id); expect(body.sub).toBe(body.credentialSubject.id); expect(body.nbf * 1000).toBe(Date.parse(body.validFrom)); expect(body.exp * 1000).toBe(Date.parse(body.validUntil));
  });
  it('does not contain the email address or the private key', () => {
    expect(JSON.stringify(badgeCredential(facts, base)).toLowerCase()).not.toContain('lina@example'); expect(publicKey(key, base)).not.toHaveProperty('d');
    expect(badgeCredential(facts, base).credentialSubject.identifier[0].identityHash).toBe(`sha256$${createHash('sha256').update('lina@example.testabc').digest('hex')}`);
  });
  it('marks withdrawn badges in the public list', () => {
    const bits = gunzipSync(Buffer.from(statusBits([0, 9, 131072 + 3]).slice(1), 'base64url')); expect(bits.length).toBe(16384); expect(bits[0]).toBe(128); expect(bits[1]).toBe(64);
    expect(gunzipSync(Buffer.from(statusBits([131072 + 3], 1).slice(1), 'base64url'))[0]).toBe(16);
    const list = read(statusJwt([9], 0, key, base)); expect(list.ok).toBe(true); expect(list.body.credentialSubject.type).toBe('BitstringStatusList'); expect(badgeCredential(facts, base).credentialStatus.statusListCredential).toBe(list.body.id);
  });
  it('is off without a key and refuses a weak one', () => {
    expect(signingKey('')).toBeNull(); expect(signingKey(Buffer.from(pem).toString('base64'))).not.toBeNull();
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string; expect(() => signingKey(ec)).toThrow(/RSA/);
  });
});

describe('translations', () => {
  const files = ['components/moat', 'pages/my-proof', 'pages/proof', 'pages/employers/[id]', 'pages/org', 'pages/recruiter/jobs/[id]'].flatMap((folder) => readdirSync(folder).map((name) => join(folder, name))).filter((file) => /\.tsx$/.test(file) && readFileSync(file, 'utf8').includes('@/components/moat/kit') || /moat.*\.tsx$/.test(file));
  const routes = ['me/proof', 'me/badge', 'me/follow-ups', 'org/after-hire', 'org/proof-desk', 'org/test-quality', 'jobs/[id]/proofs'].map((name) => `pages/api/v1/${name}.ts`);
  it('has French and Arabic for every text on the screens', () => {
    expect(files.length).toBeGreaterThanOrEqual(9);
    const keys = files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)].map((match) => match[1])); expect(keys.length).toBeGreaterThan(100);
    expect([...new Set(keys)].filter((key) => !hasText(key))).toEqual([]); expect(Object.values(LABELS).filter((key) => !hasText(key) && !['Didit', 'Trustedin'].includes(key))).toEqual([]);
  });
  it('and for every error the routes can answer', () => {
    const errors = routes.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/fail\(\d+, '([^']+)'\)/g)].map((match) => match[1])); expect([...new Set(errors)].filter((key) => !hasText(key))).toEqual([]);
  });
  it('fills in values and falls back to English', () => { expect(translate('fr', 'Level {n} of 5', { n: 3 })).toBe('Niveau 3 sur 5'); expect(translate('ar', 'no such text')).toBe('no such text'); });
});
