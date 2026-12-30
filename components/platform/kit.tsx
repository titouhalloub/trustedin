import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Enter, Fill, Rows } from '@/components/motion';
import { showWork } from '@/components/motion/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { LABELS } from '@/lib/platform/labels';
import { fill, readLanguage, setLanguage, useLanguage } from '@/lib/platform/language';
import { LANGUAGE_OPTIONS, WRITTEN, dirOf } from '@/lib/platform/languages';
import { cn } from '@/lib/utils';

// ------------------------------------------------------------ language
export type Names = Record<string, { en: string; kind?: string; status?: string; [lang: string]: string | undefined }>;

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['day', 86_400], ['hour', 3600], ['minute', 60]];
function timeAgo(value: string, locale: string) {
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000); const [unit, size] = UNITS.find(([, length]) => seconds >= length) || ['second', 1] as const;
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-Math.floor(unit === 'second' ? 0 : seconds / size), unit);
}
/** Texts, dates and numbers in the language the member chose. */
export function useT(active = true) {
  const { lang, texts, state } = useLanguage(active);
  const locale = dirOf(lang) === 'rtl' ? `${lang}-u-nu-latn` : lang;
  const t = (key: string | null | undefined, values?: Record<string, string | number>) => fill(texts, key, values);
  const label = (value: string | null | undefined) => (value ? t(LABELS[value] || value) : '');
  return {
    lang, dir: dirOf(lang), t, state,
    /** A stored value, such as "work_sample", in words. */
    label,
    /** The kinds of work of a job. Other sites send them as "Full-Time, Contract". */
    work: (value: string | null | undefined) => (value || '').split(',').map((part) => part.trim()).filter(Boolean)
      .map((part) => { const known = label(part.toLowerCase()); return known === part.toLowerCase() ? part : known; }).join(lang === 'ar' ? '، ' : ', '),
    skill: (names: Names | undefined, id: string) => names?.[id]?.[lang] || names?.[id]?.en || t('Unknown skill'),
    role: (role: { name: string; name_fr?: string | null; name_ar?: string | null } | undefined) => (role ? (lang === 'fr' && role.name_fr) || (lang === 'ar' && role.name_ar) || t(role.name) : ''),
    date: (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : ''),
    month: (value: string | null | undefined, long?: boolean) => (value ? new Date(value).toLocaleDateString(locale, { month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }) : ''),
    dateTime: (value: string | null | undefined) => (value ? new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : ''),
    /** "3 hours ago", in the member's language. */
    ago: (value: string | null | undefined) => (value ? timeAgo(value, locale) : ''),
    num: (value: number | string | null | undefined, digits = 1) => (value === null || value === undefined ? '–' : Number(value).toLocaleString(locale, { maximumFractionDigits: digits })),
  };
}
export type T = ReturnType<typeof useT>;
export function LanguageSelect({ className }: { className?: string }) {
  const { lang, t } = useT();
  return <Choice className={cn('max-w-48', className)} label={t('Language')} value={lang} onChange={setLanguage} options={LANGUAGE_OPTIONS} />;
}
/** Says when a page is being translated, was translated by a machine, or could not be. */
function LanguageNote() {
  const { lang, state, t } = useT();
  if (WRITTEN.includes(lang)) return null;
  return <p role={state === 'loading' ? 'status' : undefined} className="mb-4 text-[13px] text-muted-foreground">{state === 'loading' ? t('Translating the pages. The rest follows shortly.') : state === 'failed' ? t('This language is not ready yet, so some texts are in English.') : t('Translated by a machine. Read the English text before you agree to something important.')}</p>;
}

// ------------------------------------------------------------ page and data
export function PlatformPage({ title, description, back, actions, nav, children, inner }: { title: string; description?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; nav?: ReactNode; children: ReactNode; /** Already inside a page frame. */ inner?: boolean }) {
  const { lang, dir } = useT(); const Frame = inner ? 'div' : 'main';
  return (
    <Frame className={inner ? undefined : 'page'} lang={lang} dir={dir}>
      <PageHeader title={title} description={description} back={back} actions={<>{actions}{/* From this width on, the top bar has one. */}<LanguageSelect className="sm:hidden" /></>} />
      {nav}
      <LanguageNote />
      <div className="space-y-6">{children}</div>
    </Frame>
  );
}
export async function send(method: string, url: string, body?: unknown): Promise<any> {
  const request = fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Language': readLanguage() }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null);
  const response = await (method === 'GET' ? request : showWork(request));
  const answer = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(answer?.error || 'Something went wrong. Please try again.');
  return answer;
}
/** Reads an address and keeps the answer. Pass null to wait. */
export function useApi<D = any>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data: D | null; error: string }>({ url: null, data: null, error: '' });
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!url) return;
    let live = true;
    send('GET', url).then((data) => live && setState({ url, data, error: '' }), (error) => live && setState((old) => ({ url, data: old.url === url ? old.data : null, error: error.message })));
    return () => { live = false; };
  }, [url, round]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { data: state.url === url ? state.data : null, error: state.url === url ? state.error : '', reload };
}
/** Sends a change, says how it went, and tells the caller whether it worked. */
export function useSend(after?: () => void) {
  const { toast } = useToast(); const { t } = useT(); const [busy, setBusy] = useState(false);
  const run = async (method: string, url: string, body?: unknown, done?: string): Promise<any> => {
    setBusy(true);
    try { const answer = await send(method, url, body); if (done) toast({ title: done }); after?.(); return answer ?? true; } catch (error: any) { toast({ variant: 'destructive', title: t('That did not work'), description: t(error.message) }); return null; } finally { setBusy(false); }
  };
  return { run, busy };
}
export function Loading({ error }: { error?: string }) {
  const { t } = useT();
  if (error) return <p role="alert" className="rounded-md bg-card p-5 text-sm shadow-card">{t(error)}</p>;
  return <div role="status" aria-label={t('Loading')} className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
}
/** The first organization of the member, as on the other organization pages. */
export function useOrg() {
  const { data, error } = useApi<{ id: number; name: string; role: string }[]>('/api/org/mine');
  return { org: data?.[0] || null, none: !!data && !data.length, error };
}
export function NoOrg() { const { t } = useT(); return <Panel title={t('No organization yet')}><p className="text-sm text-muted-foreground">{t('Create your organization on the Organization page first.')}</p></Panel>; }

// ------------------------------------------------------------ building blocks
export function Panel({ title, text, actions, children, id }: { title: ReactNode; text?: ReactNode; actions?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <Enter as="section" id={id} className="scroll-mt-20 rounded-md bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl"><h2 className="text-base font-semibold">{title}</h2>{text && <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{text}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </Enter>
  );
}
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={cn('block min-w-0 space-y-1.5 text-[13px]', className)}><span className="block font-medium">{label}</span>{children}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</label>;
}
export const area = 'min-h-20 w-full rounded-md bg-card px-2.5 py-2 text-sm shadow-field placeholder:text-muted-foreground hover:shadow-field-hover';
export function Choice({ value, options, onChange, label, className }: { value: string; options: [string, string][]; onChange: (value: string) => void; label: string; className?: string }) {
  return <select aria-label={label} className={cn('field', className)} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>;
}
export function LevelChoice({ value, onChange, language, min = 1, label }: { value: number; onChange: (value: number) => void; language?: boolean; min?: number; label: string }) {
  const { t } = useT(); const cefr = ['–', 'A1', 'A2', 'B1', 'B2', 'C1'];
  return <Choice label={label} value={String(value)} onChange={(v) => onChange(Number(v))} options={[0, 1, 2, 3, 4, 5].filter((n) => n >= min || n === value).map((n) => [String(n), language ? `${n} · ${cefr[n]}` : t('Level {n}', { n })])} />;
}
/** A level from 0 to 5 as five blocks, filled as far as the level goes. */
export function LevelBar({ level, needed }: { level: number | null; needed?: number }) {
  const { t, num } = useT();
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={level === null ? t('No proof yet') : `${t('Level {n}', { n: num(level) })}${needed ? `, ${t('needs {n}', { n: num(needed) })}` : ''}`}>
      <span className="flex gap-0.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="relative h-2 w-5 overflow-hidden rounded-[2px] bg-gray-200"><Fill className="absolute inset-y-0 start-0 bg-foreground" index={i} percent={Math.max(0, Math.min(1, (level ?? 0) - i)) * 100} /></span>)}</span>
      <span className="min-w-14 text-[13px] tabular-nums">{level === null ? '–' : num(level)}{needed ? <span className="text-muted-foreground"> / {num(needed)}</span> : null}</span>
    </span>
  );
}
/** Fit is shown as a range. The wider it is, the less has been proven. */
export function FitRange({ low, high }: { low: number; high: number }) {
  const { t, num } = useT(); const a = Math.round(low); const b = Math.round(high);
  return (
    <span className="block min-w-36" role="img" aria-label={t('Fit between {low} and {high} percent', { low: a, high: b })}>
      <span className="flex items-baseline justify-between text-sm font-medium tabular-nums"><span dir="ltr">{num(a)}–{num(b)}%</span></span>
      <span className="relative mt-1 block h-2 rounded-full bg-gray-200"><Fill className="absolute inset-y-0 rounded-full bg-foreground" style={{ insetInlineStart: `${a}%` }} percent={Math.max(2, b - a)} /></span>
    </span>
  );
}
const TONE: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = { meets: 'success', close: 'warning', below: 'destructive', unknown: 'secondary' };
export function SkillLines({ lines, names }: { lines: any[]; names: Names }) {
  const { t, label, skill, num } = useT();
  return (
    <Rows className="divide-y">
      {lines.map((line) => (
        <li key={line.skill_id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5 text-sm">
          <span className="min-w-40 flex-1"><span className="font-medium">{skill(names, line.skill_id)}</span>{line.must_have && <span className="ms-2 text-xs text-muted-foreground">{t('Must have')}</span>}
            {line.through && <span className="block text-xs text-muted-foreground">{t('Part of the credit comes from {skill}', { skill: skill(names, line.through) })}</span>}</span>
          <LevelBar level={line.level} needed={line.needed} />
          <span className="w-28 text-xs text-muted-foreground tabular-nums">{t('{n}% certain', { n: num(line.confidence * 100, 0) })}</span>
          <Badge variant={TONE[line.verdict]}>{label(line.verdict)}</Badge>
        </li>
      ))}
    </Rows>
  );
}
export function RuleList({ rules }: { rules: { rule: string; value: string; answer: string }[] }) {
  const { label } = useT();
  if (!rules?.length) return null;
  return <ul className="flex flex-wrap gap-2">{rules.map((rule) => <li key={rule.rule}><Badge variant={rule.answer === 'yes' ? 'success' : rule.answer === 'no' ? 'warning' : 'secondary'}>{label(`rule_${rule.rule}`)}: {rule.value} · {label(`answer_${rule.answer}`)}</Badge></li>)}</ul>;
}
/** Finds a skill in three languages, or keeps the typed name as a new one. */
export function SkillPicker({ value, onPick, allowNew = true, label }: { value?: string; onPick: (skill: { id: string | null; name: string; names?: Names[string] }) => void; allowNew?: boolean; label: string }) {
  const { t, lang } = useT(); const list = useId();
  const [text, setText] = useState(''); const [found, setFound] = useState<any[]>([]); const [open, setOpen] = useState(false);
  useEffect(() => {
    if (text.trim().length < 2) { setFound([]); return; }
    let live = true;
    const timer = setTimeout(() => send('GET', `/api/v1/skills?q=${encodeURIComponent(text)}`).then((answer) => live && setFound(answer.skills), () => live && setFound([])), 200);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);
  const pick = (skill: any) => { onPick(skill ? { id: skill.id, name: skill[lang], names: skill } : { id: null, name: text.trim() }); setText(''); setOpen(false); };
  return (
    <div className="relative">
      <input className="field w-full" role="combobox" aria-label={label} aria-expanded={open && text.length > 1} aria-controls={list} placeholder={value || t('Type a skill')} value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); if (e.key === 'Enter') { e.preventDefault(); if (found[0]) pick(found[0]); else if (allowNew && text.trim().length > 1) pick(null); } }} />
      {open && text.trim().length > 1 && (
        <ul id={list} role="listbox" className="absolute inset-x-0 top-9 z-30 max-h-60 overflow-y-auto rounded-md bg-card p-1 shadow-menu">
          {found.map((skill) => <li key={skill.id} role="option" aria-selected={false}><button type="button" className="w-full rounded px-2 py-1.5 text-start text-sm hover:bg-accent" onClick={() => pick(skill)}>{skill[lang]}</button></li>)}
          {allowNew && <li role="option" aria-selected={false}><button type="button" className="w-full rounded px-2 py-1.5 text-start text-sm text-muted-foreground hover:bg-accent" onClick={() => pick(null)}>{t('Add “{name}” as a new skill', { name: text.trim() })}</button></li>}
        </ul>
      )}
    </div>
  );
}
export type NeedRow = { skill_id: string | null; name: string; min_level: number; importance: number; must_have: boolean; reason?: string };
/** Table for writing down what a job or a role needs. */
export function NeedsEditor({ value, onChange, names }: { value: NeedRow[]; onChange: (rows: NeedRow[]) => void; names: Names }) {
  const { t, skill } = useT();
  const set = (index: number, change: Partial<NeedRow>) => onChange(value.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const nameOf = (row: NeedRow) => (row.skill_id && names[row.skill_id] ? skill(names, row.skill_id) : row.name);
  return (
    <div className="space-y-4">
      <Rows className="divide-y">
        {value.map((row, i) => (
          <li key={row.skill_id || row.name} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] sm:items-center">
            <div className="min-w-0"><p className="text-sm font-medium">{nameOf(row)}{!row.skill_id && <Badge variant="secondary" className="ms-2">{t('New')}</Badge>}</p>
              <input className="mt-1 w-full bg-transparent text-xs text-muted-foreground placeholder:text-muted-foreground" placeholder={t('Why is this needed?')} aria-label={t('Reason for {skill}', { skill: nameOf(row) })} value={row.reason || ''} onChange={(e) => set(i, { reason: e.target.value })} /></div>
            <LevelChoice label={t('Level for {skill}', { skill: nameOf(row) })} value={row.min_level} onChange={(min_level) => set(i, { min_level })} language={names[row.skill_id || '']?.kind === 'language'} />
            <Choice label={t('Importance of {skill}', { skill: nameOf(row) })} value={String(row.importance)} onChange={(v) => set(i, { importance: Number(v) })} options={[1, 2, 3, 4, 5].map((n) => [String(n), t('Importance {n}', { n })])} />
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={row.must_have} onChange={(e) => set(i, { must_have: e.target.checked })} />{t('Must have')}</label>
            <Button size="sm" variant="ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={t('Remove {skill}', { skill: nameOf(row) })}>{t('Remove')}</Button>
          </li>
        ))}
      </Rows>
      <div className="max-w-sm"><SkillPicker label={t('Add a skill')} value={t('Add a skill')} onPick={(picked) => {
        if (value.some((row) => (picked.id ? row.skill_id === picked.id : row.name === picked.name))) return;
        if (picked.id && picked.names) names[picked.id] = picked.names;
        onChange([...value, { skill_id: picked.id, name: picked.name, min_level: 3, importance: 3, must_have: false }]);
      }} /></div>
    </div>
  );
}
