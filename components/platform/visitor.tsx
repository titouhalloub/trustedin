import { Fragment, type ReactNode } from 'react';
import { useUser } from '@supabase/auth-helpers-react';
import { Choice, useT } from '@/components/platform/kit';
import { setLanguage, useLanguage } from '@/lib/platform/language';
import { LANGUAGES, WRITTEN } from '@/lib/platform/languages';
import { cn } from '@/lib/utils';

/** useT for pages that visitors can open. Only members can read the machine-made languages, so visitors then get English. */
export function useVisitorT() {
  const user = useUser(); const { lang: chosen } = useLanguage(false);
  const readable = WRITTEN.includes(chosen) || !!user; const words = useT(readable);
  return readable ? words : { ...words, lang: 'en', dir: 'ltr' as const };
}
/** The languages a visitor can read, and the one a member chose. */
export function VisitorLanguage({ className }: { className?: string }) {
  const { t, lang } = useVisitorT();
  return <Choice className={cn('w-auto', className)} label={t('Language')} value={lang} onChange={setLanguage} options={LANGUAGES.filter(([code]) => WRITTEN.includes(code) || code === lang).map(([code, name]) => [code, name])} />;
}
/** A translated text with links or bold words in place of its {values}. */
export function rich(text: string, values: Record<string, ReactNode>): ReactNode {
  return text.split(/\{(\w+)\}/).map((part, i) => <Fragment key={i}>{i % 2 ? values[part] : part}</Fragment>);
}
