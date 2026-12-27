import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';
const KEY = 'theme';

/** Runs before the page is drawn, so a dark page never flashes white. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${KEY}');if(t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && systemDark().matches));
}

export function useTheme() {
  const [theme, setState] = useState<Theme>('system');

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* storage can be switched off */ }
    if (saved === 'light' || saved === 'dark') setState(saved);
  }, []);

  useEffect(() => {
    if (theme !== 'system') return;
    const media = systemDark();
    const follow = () => { if (!['light', 'dark'].includes(localStorage.getItem(KEY) || '')) apply('system'); };
    media.addEventListener('change', follow);
    return () => media.removeEventListener('change', follow);
  }, [theme]);

  const setTheme = (next: Theme) => {
    setState(next);
    try { localStorage.setItem(KEY, next); } catch { /* the choice then lasts until the page is closed */ }
    apply(next);
  };
  return { theme, setTheme };
}
