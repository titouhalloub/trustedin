import { Rows } from '@/components/motion';
import { useState } from 'react';
import { Check, Field, NoOrg, Page, Panel, Quiet, useAction, useData, useOrg, useTexts, Waiting } from '@/components/moat/kit';
import OrgNav from '@/components/org/OrgNav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LANGUAGES } from '@/lib/platform/languages';

const LANGS: Record<string, string> = Object.fromEntries(LANGUAGES.map(([code, name]) => [code, name]));
const API = '/api/v1/org/test-quality';
export default function TestQuality() {
  const { t, num, skill, label } = useTexts(); const { org, none, error: orgError } = useOrg(); const { data, error, reload } = useData(org && `${API}?org=${org.id}`); const { run, busy } = useAction(reload); const [only, setOnly] = useState(false); const [count, setCount] = useState(50);
  const bad = (item: any) => item.worn || item.flags.some((flag: string) => flag !== 'not_enough') || item.languages.some((other: any) => other.unfair); const items: any[] = data?.items.filter((item: any) => !only || bad(item)) || [];
  return (
    <Page title={t('Test quality')} description={t('Protect your tests and find questions that work badly.')} nav={<OrgNav />}>
      {none ? <NoOrg /> : !data ? <Waiting error={orgError || error} /> : <>
        <Panel title={t('Protection')} text={t('Each person gets different questions when a test has more questions than it asks.')}>{!data.tests.length ? <Quiet>{t('You have no tests yet.')}</Quiet> : <Rows className="divide-y">{data.tests.map((test: any) => <Protection key={test.id} test={test} busy={busy} lang={LANGS[test.lang]} save={(body) => run('PATCH', API, { organization_id: org!.id, test: test.id, ...body })} />)}</Rows>}</Panel>
        <Panel title={t('Questions')} text={t('A question is judged after 30 answers.')} actions={<Check checked={only} onChange={setOnly}>{t('Only show problems')}</Check>}>
          {!items.length ? <Quiet>{t('No questions to show.')}</Quiet> : <Rows className="divide-y">{items.slice(0, count).map((item) => {
            const others = data.items.filter((other: any) => other.lang !== item.lang && other.skill_id === item.skill_id && other.level === item.level && !(item.same_as && other.same_as === item.same_as) && !item.languages.some((known: any) => known.lang === other.lang));
            return (
              <li key={item.id} className="space-y-2 py-3"><p className="text-sm font-medium" dir="auto">{item.question}</p>
                <p className="text-xs text-muted-foreground">{skill(data.names, item.skill_id)} · {t('Level {n} of 5', { n: item.level })} · {LANGS[item.lang]} · {t('Answers: {n}', { n: num(item.answers) })}{item.right !== null && ` · ${t('{n}% right', { n: num(Math.round(item.right * 100)) })}`} · {t('Shown: {n}', { n: num(item.shown) })}</p>
                <div className="flex flex-wrap items-center gap-2">{!bad(item) && !item.flags.length && <Badge variant="success">{t('Works well')}</Badge>}{item.flags.map((flag: string) => <Badge key={flag} variant={flag === 'not_enough' ? 'secondary' : 'warning'}>{label(flag)}</Badge>)}{item.worn && <Badge variant="warning">{t('Shown too often')}</Badge>}{item.languages.filter((other: any) => other.unfair).map((other: any) => <Badge key={other.lang} variant="destructive">{t('Unfair compared with {lang}', { lang: LANGS[other.lang] })}</Badge>)}
                  {!!others.length && <select className="field max-w-56" aria-label={t('Same question in another language')} value="" disabled={busy} onChange={(e) => run('PATCH', API, { organization_id: org!.id, item: item.id, same_as: e.target.value })}><option value="">{t('Same question in another language')}</option>{others.map((other: any) => <option key={other.id} value={other.id}>{LANGS[other.lang]}: {other.question.slice(0, 80)}</option>)}</select>}
                  {bad(item) && <Button size="sm" variant="outline" disabled={busy} onClick={() => run('PATCH', '/api/v1/assessments', { organization_id: org!.id, item_id: item.id, retire: true }, t('Question taken out of use.'))}>{t('Take out of use')}</Button>}</div></li>);
          })}</Rows>}
          {items.length > count && <Button size="sm" variant="outline" onClick={() => setCount(count + 100)}>{t('Show more')}</Button>}
        </Panel>
      </>}
    </Page>
  );
}
function Protection({ test, busy, save, lang }: { test: any; busy: boolean; save: (body: object) => void; lang: string }) {
  const { t, num } = useTexts(); const [form, setForm] = useState({ draw_count: String(test.draw_count ?? ''), retake_days: String(test.retake_days), max_attempts: String(test.max_attempts), max_shown: String(test.max_shown) });
  const box = (key: keyof typeof form, name: string, min: number, max: number, placeholder?: string) => <Field label={name}><input type="number" className="field w-full" min={min} max={max} placeholder={placeholder} required={!placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Field>;
  const weak = !test.supervised && test.pool < 2 * (Number(form.draw_count) || test.pool);
  return (
    <li className="py-4"><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(form); }}>
      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-medium">{test.title}</span><span className="text-muted-foreground">{lang} · {t('{n} questions in the pool', { n: num(test.pool) })}</span><Badge variant={test.supervised ? 'success' : 'secondary'}>{test.supervised ? t('Supervised') : t('Not supervised: a weaker proof')}</Badge></div>
      <div className="grid gap-4 sm:grid-cols-4">{box('draw_count', t('Questions per person'), 3, Math.min(60, test.pool), t('All'))}{box('retake_days', t('Days before a new try'), 0, 365)}{box('max_attempts', t('Tries in twelve months'), 1, 20)}{box('max_shown', t('Rest a question after'), 10, 100000)}</div>
      {weak && <Quiet>{t('For a home test, keep at least twice as many questions as you ask.')}</Quiet>}<Button size="sm" variant="outline" type="submit" disabled={busy}>{t('Save')}</Button></form></li>
  );
}
