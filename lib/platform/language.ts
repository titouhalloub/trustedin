import { useEffect, useSyncExternalStore } from 'react';
import { WRITTEN, isLanguage } from './languages';

type Texts = Record<string, string>;
/** The translation of one text, with its {values} filled in. A text without a translation stays in English. */
export function fill(texts: Texts | undefined, key: string | null | undefined, values: Record<string, string | number> = {}): string {
  return (texts?.[key || ''] || key || '').replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole));
}

// One copy for the whole app: the chosen language, the texts read so far, and how each language is doing.
const texts = new Map<string, Texts>(); const state = new Map<string, 'loading' | 'ready' | 'failed'>(); const failedAt = new Map<string, number>();
const listeners = new Set<() => void>(); let version = 0;
const changed = () => { version += 1; listeners.forEach((listener) => listener()); };
export const readLanguage = (): string => { try { const saved = localStorage.getItem('lang'); return isLanguage(saved) ? saved : 'en'; } catch { return 'en'; } };
export function setLanguage(lang: string) { try { localStorage.setItem('lang', lang); } catch { /* the choice is then lost on leaving */ } changed(); }

async function ask(method: string, lang: string): Promise<{ texts: Texts; missing: number }> {
  const response = await fetch(`/api/v1/texts?lang=${encodeURIComponent(lang)}`, { method });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
async function load(lang: string) {
  if (lang === 'en' || state.get(lang) === 'loading' || state.get(lang) === 'ready' || Date.now() - (failedAt.get(lang) || 0) < 60_000) return;
  state.set(lang, 'loading');
  try {
    if (WRITTEN.includes(lang)) {
      const { TEXTS } = await import('./i18n'); const place = lang === 'fr' ? 0 : 1;
      texts.set(lang, Object.fromEntries(Object.entries(TEXTS).map(([key, both]) => [key, both[place]])));
    } else {
      let part = await ask('GET', lang); texts.set(lang, part.texts); changed();
      // The first member who picks a language waits while it is translated, a part at a time. After that it is stored.
      for (let round = 0; part.missing > 0 && round < 20; round += 1) { part = await ask('POST', lang); texts.set(lang, { ...texts.get(lang), ...part.texts }); changed(); }
      if (part.missing > 0) throw new Error('unfinished');
    }
    state.set(lang, 'ready');
  } catch { state.set(lang, 'failed'); failedAt.set(lang, Date.now()); }
  changed();
}

const subscribe = (listener: () => void) => { listeners.add(listener); window.addEventListener('storage', listener); return () => { listeners.delete(listener); window.removeEventListener('storage', listener); }; };
/** The chosen language, its texts and its state. Pass false on pages for visitors who are not signed in. */
export function useLanguage(active = true) {
  const lang = useSyncExternalStore(subscribe, () => `${readLanguage()}|${version}`, () => 'en|0').split('|')[0];
  useEffect(() => { if (active) void load(lang); }, [active, lang]);
  return { lang, texts: texts.get(lang), state: lang === 'en' ? 'ready' as const : state.get(lang) || 'loading' as const };
}
