import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { BRAND } from '@/lib/brand';
import { TEXTS } from '../i18n';
import { LABELS } from '../labels';
import { fill } from '../language';
import { LANGUAGES, dirOf, isLanguage } from '../languages';

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? files(path) : [path]; });
const TEXT = `'((?:[^'\\\\]|\\\\.)*)'`;
const all = (source: string, pattern: string) => [...source.matchAll(new RegExp(pattern, 'g'))].flatMap((m) => m.slice(1).filter((x) => x !== undefined)).map((x) => x.replace(/\\n/g, '\n').replace(/\\'/g, "'"));
const screens = [...files('components'), ...files('pages')].filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(f, 'utf8')).filter((s) => /\buse(?:Visitor)?T\b/.test(s));
const server = ['lib/platform/server.ts', ...files('pages/api/v1'), ...files('pages/api/org'), ...files('pages/api/recruiter'), ...['account', 'safety', 'me', 'share', 'verifications'].flatMap((d) => files(`pages/api/${d}`)), 'pages/api/credits.ts'].map((f) => readFileSync(f, 'utf8'));

const menus = ['components/PeopleQuickSearch.tsx', 'components/AppShell.tsx', 'components/org/OrgNav.tsx', 'pages/recruiter/RecruiterDashboardLayout.tsx', 'pages/recruiter/dashboard.tsx', 'pages/org/index.tsx', 'pages/settings/index.tsx', 'pages/admin/index.tsx', 'pages/jobs.tsx', 'components/PeopleSearch.tsx', 'lib/roleTemplates.ts'].map((f) => readFileSync(f, 'utf8'));

const front = ['pages/index.tsx', 'components/home/HomeBar.tsx', 'components/home/HomeArt.tsx', 'components/PublicNavbar.tsx', 'components/SiteFooter.tsx', 'pages/subscriptions.tsx', 'pages/auth.tsx', 'pages/auth/reset-password.tsx', 'pages/auth/callback.tsx'].map((f) => readFileSync(f, 'utf8'));

describe('Texts in every language', () => {
  it('has every text of the pages for visitors', () => {
    const lists = front.flatMap((s) => [...s.matchAll(/\b(?:list|features): \[([^\]]*)\]/g)].flatMap((m) => all(m[1], TEXT)));
    const used = new Set([...lists, ...front.flatMap((s) => [...all(s, `\\b(?:label|title|text|lead|bestFor|cta|price|priceDetail|stage): ${TEXT}`), ...all(s, `\\[${TEXT}, \\d+\\]`), ...all(s, `set(?:Error|Message)\\(${TEXT}`), ...all(s, `[?:|] ${TEXT}`).filter((x) => /^[A-Z].*\.$/.test(x))]), BRAND.parent?.description || '', 'Sign-in failed. Please try again.']);
    expect(used.size).toBeGreaterThan(100); expect([...used].filter((text) => text && !/^\$/.test(text) && !TEXTS[text])).toEqual([]);
  });
  it('has every text of every page', () => {
    const used = new Set([...screens, ...menus].flatMap((s) => [...all(s, `\\bt\\(\\s*${TEXT}`), ...all(s, `\\bt\\([^()\\n]*?\\? ${TEXT} : ${TEXT}`), ...all(s, `\\bt\\([^\\n]*?(?:\\|\\||\\?\\?) ${TEXT}\\)`), ...all(s, `setMsg\\((?:ok \\? )?${TEXT}`)]));
    expect(used.size).toBeGreaterThan(400);
    expect([...used].filter((text) => text && !TEXTS[text])).toEqual([]);
  });
  it('has every text of the shared controls', () => {
    const used = files('components').filter((f) => f.endsWith('.tsx')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/<Say>([^<{]+)<\/Say>/g)].map((m) => m[1]));
    expect(used.length).toBeGreaterThan(3); expect(used.filter((text) => !TEXTS[text])).toEqual([]);
  });
  it('has every menu name', () => {
    const used = menus.flatMap((s) => all(s, `(?:label|title|name|text|blurb): ${TEXT}`));
    expect(used.length).toBeGreaterThan(40); expect([...new Set(used)].filter((text) => !TEXTS[text])).toEqual([]);
  });
  it('has every message the server can send', () => {
    const used = new Set(server.flatMap((s) => [...all(s, `fail\\(\\d+,\\s*${TEXT}`), ...all(s, `error: ${TEXT}`), ...all(s, `\\bid\\([^;]*?,\\s*${TEXT}\\)`).filter((x) => /^[A-Z].*\.$/.test(x))]));
    expect(used.size).toBeGreaterThan(80);
    expect([...used].filter((text) => !TEXTS[text] && !/^Method not allowed$|webhook|JSON body|submission_id|event fields/i.test(text))).toEqual([]);
  });
  it('has words for every stored value and keeps every {value}', () => {
    expect(Object.values(LABELS).filter((text) => !TEXTS[text])).toEqual([]);
    const slots = (text: string) => (text.match(/\{\w+\}/g) || []).sort().join();
    // Product names stay as they are in every language.
    const words = (text: string) => text.replace(/\{\w+\}|Trustedin|GitHub|LinkedIn|Papos?|papo|[\s·]/g, '');
    expect(Object.entries(TEXTS).filter(([en, [fr, ar]]) => slots(en) !== slots(fr) || slots(en) !== slots(ar) || !fr || (words(en) !== '' && !/[\u0600-\u06ff]/.test(ar))).map(([en]) => en)).toEqual([]);
  });
  it('fills in values and falls back to English', () => {
    expect(fill({ 'Level {n}': 'Niveau {n}' }, 'Level {n}', { n: 3 })).toBe('Niveau 3'); expect(fill({}, 'Something unknown')).toBe('Something unknown'); expect(fill(undefined, 'Level {n}', { n: 2 })).toBe('Level 2');
  });
  it('offers every language once, each usable for dates and numbers', () => {
    expect(LANGUAGES.length).toBeGreaterThan(200); expect(new Set(LANGUAGES.map(([code]) => code)).size).toBe(LANGUAGES.length);
    for (const [code, name] of LANGUAGES) { expect(code).toMatch(/^[a-z]{2,3}(-[A-Z][A-Za-z]{1,3})?$/); expect(name).toBeTruthy(); expect(() => new Date(0).toLocaleDateString(code)).not.toThrow(); }
    expect(isLanguage('ja') && isLanguage('sw') && isLanguage('pt-BR')).toBe(true); expect(isLanguage('xx1')).toBe(false); expect(dirOf('ur')).toBe('rtl'); expect(dirOf('de')).toBe('ltr');
  });
});
