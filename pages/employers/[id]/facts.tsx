import type { GetServerSideProps } from 'next';
import { PublicFrame } from '@/components/moat/kit';
import { readUiLang, texts, type UiLang } from '@/lib/moat/i18n';
import { loadEmployerFacts, type EmployerFacts } from '@/lib/moat/server';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

type Props = { facts: EmployerFacts | null; lang: UiLang };
export const getServerSideProps: GetServerSideProps<Props> = async ({ params, query, res }) => {
  const facts = await loadEmployerFacts(createSupabaseAdminClient(), Number(params?.id));
  if (facts) res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600'); else res.statusCode = 404;
  return { props: { facts, lang: readUiLang(query.lang) || 'en' } };
};
export default function EmployerFactsPage({ facts, lang }: Props) {
  const words = texts(lang); const { t, num } = words;
  if (!facts) return <PublicFrame title={t('This employer has no facts page')} words={words}><h1 className="page-title">{t('This employer has no facts page')}</h1><p className="text-sm text-muted-foreground">{t('Only organizations known to Trustedin have one.')}</p></PublicFrame>;
  const few = <span className="text-sm font-normal text-muted-foreground">{t('Not enough cases yet')}</span>; const percent = (value: number | null) => (value === null ? few : `${num(value)}%`); const title = t('Facts about {name}', { name: facts.name });
  const rows: [string, React.ReactNode, string?][] = [
    [t('Usual time to reply'), facts.reply_days === null ? few : t('{n} days', { n: num(facts.reply_days) })], [t('Applications answered'), percent(facts.answered)], [t('Jobs posted'), num(facts.jobs)], [t('Jobs that show the pay'), percent(facts.pay_shown)],
    [t('Hires confirmed by the person'), num(facts.confirmed_hires)], [t('Still there after 90 days'), percent(facts.kept_90)], [t('The job was as described'), facts.job_as_described === null ? few : t('{n} of 5', { n: num(facts.job_as_described) })],
    [t('Reports found right'), num(facts.upheld_complaints), facts.upheld_complaints ? t('{n} solved', { n: num(facts.solved_complaints) }) : undefined], [t('Proofs accepted without a new test'), percent(facts.proofs_accepted)],
  ];
  return (
    <PublicFrame title={title} words={words} index>
      <header><h1 className="page-title">{title}</h1><p className="mt-1 text-sm text-muted-foreground">{t('Counted by Trustedin from what happened, not written by the employer.')}</p></header>
      <dl className="grid gap-3 sm:grid-cols-2">{rows.map(([name, value, extra]) => <div key={name} className="rounded-md bg-card p-4 shadow-card"><dt className="text-[13px] text-muted-foreground">{name}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}{extra && <span className="ms-2 text-sm font-normal text-muted-foreground">{extra}</span>}</dd></div>)}</dl>
      <p className="text-xs text-muted-foreground">{t('Shares are shown from five cases, so nobody can be recognised.')}</p>
    </PublicFrame>
  );
}
