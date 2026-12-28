import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { LABELS, TEXTS, translate } from '../i18n';

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? files(path) : [path]; });
const TEXT = `'((?:[^'\\\\]|\\\\.)*)'`;
const all = (source: string, pattern: string) => [...source.matchAll(new RegExp(pattern, 'g'))].flatMap((m) => m.slice(1).filter((x) => x !== undefined)).map((x) => x.replace(/\\'/g, "'"));
const screens = [...files('components/platform'), ...files('pages')].filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(f, 'utf8')).filter((s) => s.includes('useT'));
const server = ['lib/platform/server.ts', ...files('pages/api/v1')].map((f) => readFileSync(f, 'utf8'));

describe('French and Arabic texts', () => {
  it('has every text of every page', () => {
    const used = new Set(screens.flatMap((s) => [...all(s, `\\bt\\(\\s*${TEXT}`), ...all(s, `\\bt\\([^'()]*\\? ${TEXT} : ${TEXT}`)]));
    expect(used.size).toBeGreaterThan(400);
    expect([...used].filter((text) => !TEXTS[text])).toEqual([]);
  });
  it('has every message the server can send', () => {
    const used = new Set(server.flatMap((s) => [...all(s, `fail\\(\\d+,\\s*${TEXT}`), ...all(s, `error: ${TEXT}`), ...all(s, `\\bid\\([^;]*?,\\s*${TEXT}\\)`).filter((x) => /^[A-Z].*\.$/.test(x))]));
    expect(used.size).toBeGreaterThan(80);
    expect([...used].filter((text) => !TEXTS[text] && text !== 'Method Not Allowed')).toEqual([]);
  });
  it('has words for every stored value and keeps every {value}', () => {
    expect(Object.values(LABELS).filter((text) => !TEXTS[text])).toEqual([]);
    const slots = (text: string) => (text.match(/\{\w+\}/g) || []).sort().join();
    expect(Object.entries(TEXTS).filter(([en, [fr, ar]]) => slots(en) !== slots(fr) || slots(en) !== slots(ar) || !fr || !/[\u0600-\u06ff]/.test(ar)).map(([en]) => en)).toEqual([]);
  });
  it('fills in values and falls back to English', () => {
    expect(translate('fr', 'Level {n}', { n: 3 })).toBe('Niveau 3'); expect(translate('ar', 'Something unknown')).toBe('Something unknown');
  });
});
