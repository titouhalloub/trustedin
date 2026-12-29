import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Logo from '@/components/Logo';
import { loadClientProfile, type ClientProfile } from '@/lib/clientProfile';
import { parseLang, t, type Lang } from '@/lib/shareI18n';

type Props = { profile: ClientProfile | null; lang: Lang };

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, query, res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const profile = await loadClientProfile(String(params?.token || ''));
  const lang = parseLang(query.lang, profile?.lang || 'en');
  return { props: { profile: profile ? JSON.parse(JSON.stringify(profile)) : null, lang } };
};

const year = (d: string | null) => (d ? new Date(d).getFullYear() : '');

export default function SharedProfile({ profile, lang }: Props) {
  const L = t(lang);
  if (!profile) return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto flex max-w-md flex-col items-center gap-6 px-4 py-16 text-center">
      <Head><title>{`${L.notFound} · Trustedin`}</title><meta name="robots" content="noindex" /></Head>
      <Logo />
      <h1 className="text-base font-medium">{L.notFound}</h1>
    </main>
  );
  const { person, org } = profile;
  const confirmLabel = (c: NonNullable<ClientProfile['experiences'][0]['confirmation']>) =>
    c.channel === 'partner' ? `${L.confirmedPlacement}${c.by ? ` — ${c.by}` : ''}` :
    c.tier >= 2 ? L.confirmedMember : c.by ? `${L.confirmedEmployer} ${c.by}` : L.confirmedEmail;

  return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="mx-auto max-w-2xl p-4 sm:p-8">
      <Head><title>{person.full_name || L.verifiedProfile}</title><meta name="robots" content="noindex,nofollow" /></Head>
      <div className="overflow-hidden rounded-xl bg-card shadow-card">
        <header className="flex items-center justify-between border-b px-5 py-3 text-sm text-muted-foreground">
          <strong className="text-foreground">{org?.name || 'Trustedin'}</strong>
          <span>{L.verifiedProfile}</span>
        </header>
        <section className="px-5 py-4 space-y-3">
          <div className="flex items-center gap-4">
            {person.avatar_url && <img src={person.avatar_url} alt="" className="h-16 w-16 rounded-full object-cover" />}
            <div>
              <h1 className="text-xl font-semibold">{person.full_name}</h1>
              {person.headline && <p className="text-muted-foreground">{person.headline}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            {person.identity_verified && <span className="rounded-full bg-green-50 px-3 py-1 text-green-900">✓ {L.identity}</span>}
            {profile.reference_count > 0 && <span className="rounded-full bg-green-50 px-3 py-1 text-green-900">✓ {L.references(profile.reference_count)}</span>}
            {profile.credentials.map((c, i) => (
              <span key={i} className="rounded-full bg-blue-50 px-3 py-1 text-blue-900">✓ {c.title}{c.level ? ` ${c.level}` : ''} — {L.assessedBy} {c.org}</span>
            ))}
          </div>
        </section>
        {profile.experiences.length > 0 && (
          <section className="border-t px-5 py-4">
            <h2 className="mb-2 font-semibold">{L.experience}</h2>
            <ul className="space-y-3">{profile.experiences.map((e, i) => (
              <li key={i}>
                <div>{e.title}, {e.company} <span className="text-muted-foreground text-sm">{year(e.start)}–{e.current ? L.present : year(e.end)}</span></div>
                {e.confirmation && <div className="text-sm text-success">✓ {confirmLabel(e.confirmation)}</div>}
              </li>
            ))}</ul>
          </section>
        )}
        {profile.education.length > 0 && (
          <section className="border-t px-5 py-4">
            <h2 className="mb-2 font-semibold">{L.education}</h2>
            <ul className="space-y-1 text-sm">{profile.education.map((e, i) => <li key={i}>{[e.degree, e.field].filter(Boolean).join(', ')} — {e.school}</li>)}</ul>
          </section>
        )}
        {profile.skills.length > 0 && (
          <section className="border-t px-5 py-4 text-sm"><h2 className="mb-2 font-semibold">{L.skills}</h2>{profile.skills.join(' · ')}</section>
        )}
        <footer className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
          <span>{L.poweredBy}</span>
          {org?.contact_email && <a className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground" href={`mailto:${org.contact_email}?subject=${encodeURIComponent(person.full_name || '')}`}>{L.contact(org.name)}</a>}
        </footer>
      </div>
    </main>
  );
}
