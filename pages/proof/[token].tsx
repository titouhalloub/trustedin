import type { GetServerSideProps } from 'next';
import { ProofLine, PublicFrame } from '@/components/moat/kit';
import { Badge } from '@/components/ui/badge';
import { readUiLang, texts, type UiLang } from '@/lib/moat/i18n';
import { loadSharedProof, type SharedProof } from '@/lib/moat/server';
import { inLanguage } from '@/lib/platform/server';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

type Props = { shared: SharedProof | null; lang: UiLang };
export const getServerSideProps: GetServerSideProps<Props> = async ({ params, query, res }) => {
  res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
  const lang = readUiLang(query.lang) || 'en';
  const shared = await inLanguage(lang, () => loadSharedProof(createSupabaseAdminClient(), String(params?.token || '')));
  if (!shared) res.statusCode = 404;
  return { props: { shared: JSON.parse(JSON.stringify(shared)), lang } };
};
/** What someone sees when a member shares a proof link. No account needed. */
export default function SharedProofPage({ shared, lang }: Props) {
  const words = texts(lang); const { t, num, date, skill } = words;
  if (!shared) return <PublicFrame title={t('This link does not work any more')} words={words}><h1 className="page-title">{t('This link does not work any more')}</h1><p className="text-sm text-muted-foreground">{t('It was stopped, it has ended, or the address is not complete. Ask the person for a new one.')}</p></PublicFrame>;
  return (
    <PublicFrame title={t('Proof of skills')} words={words}>
      <header className="space-y-1"><p className="text-sm text-muted-foreground">{t('Proof of skills')}</p><h1 className="page-title">{shared.name || t('Name not shown')}</h1>{shared.identity && <Badge variant="success">{t('Identity checked on {date}', { date: date(shared.identity.on) })}</Badge>}</header>
      {!shared.skills.length && <p className="text-sm">{t('Nothing to show for the chosen skills any more.')}</p>}
      {shared.skills.map((row) => (
        <section key={row.skill_id} className="space-y-3 rounded-md bg-card p-4 shadow-card sm:p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-semibold">{skill(shared.names, row.skill_id)}</h2><p className="text-sm">{t('Level {n} of 5', { n: num(row.level) })} · {t('{n}% certain', { n: num(Math.round(row.confidence * 100)) })}</p></div>
          {row.conflict && <p className="text-[13px] text-amber-700">{t('The strong proofs disagree. Ask the person about it.')}</p>}<ul className="space-y-1.5">{row.proofs.map((proof, i) => <ProofLine key={i} proof={proof} words={words} />)}</ul></section>))}
      <footer className="space-y-1 text-xs text-muted-foreground"><p>{t('“Certain” grows with every proof that someone else checked. A person’s own statement counts very little.')}</p><p>{t('Read from Trustedin just now. The link works until {date}.', { date: date(shared.until) })}</p></footer>
    </PublicFrame>
  );
}
