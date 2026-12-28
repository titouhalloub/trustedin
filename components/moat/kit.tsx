import Head from 'next/head';
import { useCallback, useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import Logo from '@/components/Logo';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { readUiLang, texts, type Texts, type UiLang } from '@/lib/moat/i18n';

// The language is the same browser setting the other pages use.
const listeners = new Set<() => void>();
const saved = (): UiLang => { try { return readUiLang(localStorage.getItem('lang')) || 'en'; } catch { return 'en'; } };
const subscribe = (listener: () => void) => { listeners.add(listener); window.addEventListener('storage', listener); return () => { listeners.delete(listener); window.removeEventListener('storage', listener); }; };
export const useTexts = (): Texts => texts(useSyncExternalStore<UiLang>(subscribe, saved, () => 'en'));
const choose = (lang: string) => { try { localStorage.setItem('lang', lang); } catch { /* the choice is then lost on leaving */ } listeners.forEach((listener) => listener()); };
function LanguageSelect({ value, onChange, label }: { value: UiLang; onChange: (lang: string) => void; label: string }) {
  return <select className="field" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value="en">English</option><option value="fr">Français</option><option value="ar">العربية</option></select>;
}

export function Page({ title, description, nav, back, actions, children }: { title: string; description?: ReactNode; nav?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; children: ReactNode }) {
  const { lang, dir, t } = useTexts();
  return (
    <main className="page" lang={lang} dir={dir}>
      <PageHeader title={title} description={description} back={back} actions={<>{actions}<LanguageSelect value={lang} onChange={choose} label={t('Language')} /></>} />
      {nav}<div className="space-y-6">{children}</div>
    </main>
  );
}
/** Frame of a page anyone can open. The language is in the address, so the server can draw the right one. */
export function PublicFrame({ title, words, index, children }: { title: string; words: Texts; index?: boolean; children: ReactNode }) {
  const { lang, dir, t } = words;
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-4 sm:p-8" lang={lang} dir={dir}>
      <Head><title>{`${title} · Trustedin`}</title>{!index && <meta name="robots" content="noindex,nofollow" />}<meta name="referrer" content="no-referrer" /></Head>
      <div className="flex items-center justify-between gap-3"><Logo /><LanguageSelect value={lang} label={t('Language')} onChange={(next) => { const url = new URL(window.location.href); url.searchParams.set('lang', next); window.location.assign(url.toString()); }} /></div>
      {children}
    </main>
  );
}
export async function send(method: string, url: string, body?: unknown): Promise<any> {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  const answer = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(answer?.error || 'Something went wrong. Please try again.');
  return answer;
}
/** Reads an address. `data` stays on screen while it is read again. Pass null to wait. */
export function useData<D = any>(url: string | null) {
  const [state, setState] = useState<{ data: D | null; error: string }>({ data: null, error: '' }); const [round, setRound] = useState(0);
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    send('GET', url).then((data) => live && setState({ data, error: '' }), (error) => live && setState((old) => ({ data: old.data, error: error.message })));
    return () => { live = false; };
  }, [url, round]);
  return { ...state, reload: useCallback(() => setRound((n) => n + 1), []) };
}
/** Sends a change, says what happened, and reads the page again. Gives back the answer, or null when it failed. */
export function useAction(after?: () => void) {
  const { toast } = useToast(); const { t } = useTexts(); const [busy, setBusy] = useState(false);
  const run = async (method: string, url: string, body?: unknown, done = t('Saved.')) => {
    setBusy(true);
    try { const answer = await send(method, url, body); if (done) toast({ title: done }); after?.(); return answer; } catch (error: any) { toast({ variant: 'destructive', title: t('That did not work'), description: t(error.message) }); return null; } finally { setBusy(false); }
  };
  return { run, busy };
}
export function Waiting({ error }: { error?: string }) {
  const { t } = useTexts();
  return error ? <p role="alert" className="rounded-md bg-card p-5 text-sm shadow-card">{t(error)}</p> : <div role="status" aria-label={t('Loading')} className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
}
export function useOrg() { const { data, error } = useData<{ id: number; name: string; role: string }[]>('/api/org/mine'); return { org: data?.[0] || null, none: !!data && !data.length, error }; }
export function NoOrg() { const { t } = useTexts(); return <Panel title={t('No organization yet')} text={t('Create your organization on the Organization page first.')} />; }

export function Panel({ title, text, actions, children }: { title: ReactNode; text?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rounded-md bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl"><h2 className="text-base font-semibold">{title}</h2>{text && <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{text}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  );
}
export const Quiet = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1.5 text-[13px]"><span className="block font-medium">{label}</span>{children}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</label>;
}
export const Check = ({ checked, onChange, disabled, children }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; children: ReactNode }) => (
  <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
);
export function LevelSelect({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <select className="field" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{['1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'].map((n) => <option key={n}>{n}</option>)}</select>;
}
/** Skill name in any of the three languages, with known names offered while typing. */
export function SkillInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t, lang } = useTexts(); const list = useId(); const [found, setFound] = useState<any[]>([]);
  useEffect(() => {
    if (value.trim().length < 2) { setFound([]); return undefined; }
    let live = true; const timer = setTimeout(() => send('GET', `/api/v1/skills?q=${encodeURIComponent(value)}`).then((answer) => live && setFound(answer.skills), () => undefined), 200);
    return () => { live = false; clearTimeout(timer); };
  }, [value]);
  return <><input className="field w-full" aria-label={t('Skill')} list={list} maxLength={100} value={value} onChange={(e) => onChange(e.target.value)} /><datalist id={list}>{found.map((skill) => <option key={skill.id} value={skill[lang]} />)}</datalist></>;
}
export type PublicProof = { source: string; level: number; by: string | null; on: string; until: string | null; strong: boolean };
export function ProofLine({ proof, words }: { proof: PublicProof; words: Texts }) {
  const { t, label, num, date } = words;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      <span className="font-medium">{label(proof.source)}</span>{proof.by && <span>{t('by {name}', { name: proof.by })}</span>}<span>{t('Level {n} of 5', { n: num(proof.level) })}</span>
      <span className="text-muted-foreground">{date(proof.on)}{proof.until && ` · ${t('valid until {date}', { date: date(proof.until) })}`}</span>{proof.strong && <Badge variant="success">{t('Checked by someone else')}</Badge>}
    </li>
  );
}
/** One check-in after a hire: the open question as a small form, or what was answered. */
export function CheckIn({ row, own, question, rating, hint, onSend, busy }: { row: any; own: boolean; question: string; rating: string; hint?: string; onSend: (answer: { id: string; still_employed: boolean; rating: number | null; note: string }) => void; busy: boolean }) {
  const { t, num, date } = useTexts(); const [still, setStill] = useState(''); const [score, setScore] = useState(''); const [note, setNote] = useState(''); const name = useId();
  if (own && row.status === 'open') return (
    <form className="space-y-3 rounded-md border p-3" onSubmit={(e) => { e.preventDefault(); onSend({ id: row.id, still_employed: still === 'yes', rating: score ? Number(score) : null, note }); }}>
      <p className="text-sm font-medium">{t('After {n} days', { n: row.day })}</p>
      <fieldset className="text-[13px]"><legend className="mb-1 font-medium">{question}</legend>{(['yes', 'no'] as const).map((value) => <label key={value} className="me-4 inline-flex items-center gap-1.5"><input type="radio" required name={name} value={value} checked={still === value} onChange={() => setStill(value)} />{value === 'yes' ? t('Yes') : t('No')}</label>)}</fieldset>
      <Field label={rating} hint={t('1: not at all, 5: fully')}><select className="field" value={score} onChange={(e) => setScore(e.target.value)}><option value="">–</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
      <Field label={t('Note (optional)')} hint={hint}><textarea className="min-h-16 w-full rounded-md bg-card px-2.5 py-2 text-sm shadow-field" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <button type="submit" disabled={busy || !still} className="h-8 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50">{t('Send answer')}</button>
    </form>
  );
  return (
    <p className="text-[13px]"><span className="font-medium">{t('After {n} days', { n: row.day })}</span>{' · '}
      {row.status === 'answered' ? <>{row.still_employed ? t('Still there') : t('No longer there')}{row.rating && ` · ${t('Rating {n} of 5', { n: num(row.rating) })}`}{row.note && <span className="block text-muted-foreground">{row.note}</span>}</>
        : <span className="text-muted-foreground">{row.status === 'skipped' ? t('Closed without an answer') : t('Due on {date}', { date: date(row.due_on) })}</span>}</p>
  );
}
