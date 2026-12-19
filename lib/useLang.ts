import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { parseLang, type Lang } from '@/lib/shareI18n';

/** Language for client/verifier pages: ?lang=fr|en wins, then the last choice saved in this browser, else English. */
export function useLang(): [Lang, (l: Lang) => void] {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  useEffect(() => {
    if (!router.isReady) return;
    const q = router.query.lang;
    if (q === 'fr' || q === 'en') { setLang(q); try { localStorage.setItem('lang', q); } catch {} return; }
    try { setLang(parseLang(localStorage.getItem('lang'))); } catch {}
  }, [router.isReady, router.query.lang]);
  const change = (l: Lang) => { setLang(l); try { localStorage.setItem('lang', l); } catch {} };
  return [lang, change];
}
