import type { CSSProperties } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import type { GetServerSidePropsContext } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { BadgeCheck, BriefcaseBusiness, ChevronRight, Gauge, MessageSquare, PanelsTopLeft, UsersRound } from 'lucide-react';
import { HomeBar } from '@/components/home/HomeBar';
import { BoardArt, ClaimsArt, HeroMark, StepsArt } from '@/components/home/HomeArt';
import { HeroPoints } from '@/components/home/HeroPoints';
import { Reveal } from '@/components/motion';
import { rich, useVisitorT } from '@/components/platform/visitor';
import { BRAND } from '@/lib/brand';

const SIGN_UP = '/auth?view=sign_up';

const POINTS = [
  { title: 'A score from 0 to 1,000', text: 'with the evidence behind it, so people can see where it comes from.' },
  { title: 'An identity check, done once', text: 'with your document. Until then your score cannot go above 399.' },
  { title: 'Work confirmed by people', text: 'who were there: managers and colleagues answer by email or from their account.' },
];

const STRIP = [
  { href: '#features', label: 'Identity', icon: BadgeCheck },
  { href: '#report', label: 'Report', icon: Gauge },
  { href: '#report', label: 'References', icon: UsersRound },
  { href: '#more', label: 'Papos', icon: PanelsTopLeft },
  { href: '#recruiters', label: 'Recruiting', icon: BriefcaseBusiness },
  { href: '#more', label: 'Messages', icon: MessageSquare },
];

const STORIES = [
  {
    id: 'features', title: 'Show what is confirmed, next to what you say', art: <ClaimsArt />,
    lead: 'One profile', text: 'that separates evidence from claims, for clients, recruiters and people you worked with.',
    list: ['For professionals', 'Trust Score', 'Confirmed experience', 'Network and messages', 'Job applications'],
  },
  {
    id: 'report', title: 'Three steps to a report people can check', art: <StepsArt />,
    lead: 'Ask people who know your work.', text: 'Then share the result as a private link you can switch off at any time.',
    list: ['How it works', 'Confirm who you are', 'Ask for confirmations', 'Share the report'],
  },
  {
    id: 'recruiters', title: 'Hire from evidence, with your whole team', art: <BoardArt />,
    lead: 'Search by skill, place and Trust Score,', text: 'then move people through a shared hiring board.',
    list: ['For recruiters', 'Candidate search', 'Hiring board', 'Job posts', 'Team roles'],
  },
];

const FOOTER = [
  { title: 'Product', links: [{ href: '#features', label: 'What you get' }, { href: '#report', label: 'How it works' }, { href: '#more', label: 'Papos and messages' }] },
  { title: 'Recruiting', links: [{ href: '#recruiters', label: 'For recruiters' }, { href: '/subscriptions', label: 'Pricing' }] },
  { title: 'Company', links: [{ href: '/contact', label: 'Contact' }, ...(BRAND.parent ? [{ href: '#about', label: 'About us' }] : [])] },
  { title: 'Legal', links: [{ href: '/privacy', label: 'Privacy' }, { href: '/terms', label: 'Terms' }] },
  { title: 'Start', links: [{ href: '/auth', label: 'Sign in' }, { href: SIGN_UP, label: 'Create your profile' }] },
  { title: 'Page', links: [{ href: '#top', label: 'Back to top' }] },
];

function StripLinks({ copy = false }: { copy?: boolean }) {
  const { t } = useVisitorT();
  return (
    <div className="home-names" aria-hidden={copy || undefined}>
      {STRIP.map(({ href, label, icon: Icon }) => <a key={label} href={href} tabIndex={copy ? -1 : undefined}><Icon aria-hidden size={22} />{t(label)}</a>)}
    </div>
  );
}

export default function Home() {
  const parent = BRAND.parent;
  const { t, lang, dir } = useVisitorT();
  return (
    <div className="home" id="top" lang={lang} dir={dir}>
      <Head>
        <title>{`${BRAND.name}: ${t('trust you can show')}`}</title>
        <meta key="description" name="description" content={t('A professional profile with a Trust Score, and the evidence behind it.')} />
      </Head>
      <a href="#main" className="home-skip">{t('Skip to content')}</a>
      <HomeBar />

      <main className="home-main" id="main">
        <div className="home-wrap home-banner">
          <div className="home-banner-inner">
            <div className="home-news">
              <div className="home-news-copy"><span className="home-badge">{t('Papos')}</span><p>{t('Turn one piece of your work into a live app')}</p></div>
              <a href="#more" className="home-button" data-variant="secondary" data-size="small">{t('See how')}<ChevronRight aria-hidden size={14} className="rtl:rotate-180" /></a>
            </div>
          </div>
        </div>

        <div className="home-wrap">
          <section className="home-hero" aria-labelledby="hero-heading">
            <div className="home-stage">
              <HeroMark />
              <div className="home-head">
                <h1 id="hero-heading" className="home-title">{t('Trust you can show')}</h1>
                <p className="home-caption">{t('A professional profile with a Trust Score, and the evidence behind it.')}</p>
                <div className="home-actions">
                  <Link href={SIGN_UP} className="home-button">{t('Create your profile')}</Link>
                  <a href="#report" className="home-button" data-variant="secondary">{t('How it works')}</a>
                </div>
              </div>
              <HeroPoints points={POINTS} />
            </div>
            <nav className="home-strip" aria-label={t('On this page')}>
              <div className="home-rail"><StripLinks /><StripLinks copy /></div>
            </nav>
          </section>

          <div className="home-stories">
            {STORIES.map((story, index) => (
              <section className="home-story" id={story.id} key={story.id} data-reverse={index % 2 ? '' : undefined} aria-labelledby={`${story.id}-title`}>
                <Reveal className="home-heading"><h2 className="home-display" id={`${story.id}-title`}>{t(story.title)}</h2></Reveal>
                <div className="home-split">
                  {story.art}
                  <Reveal className="home-aside" index={1}>
                    <p><strong>{t(story.lead)}</strong> {t(story.text)}</p>
                    <ul className="home-list">{story.list.map((item) => <li key={item}>{t(item)}</li>)}</ul>
                  </Reveal>
                </div>
              </section>
            ))}
          </div>

          <section className="home-updates" id="more" aria-labelledby="more-title">
            <Reveal className="home-heading"><h2 className="home-display" id="more-title">{t('More ways to be known for your work')}</h2></Reveal>
            <div className="home-cards">
              <Reveal className="home-grid">
                <Link href={SIGN_UP} className="home-card">
                  <i className="home-papo" aria-hidden="true"><span className="home-window"><span /><span /></span></i>
                  <span className="home-card-text"><strong>{t('Papos')}</strong><span>{t('Give one piece of work its own page, or have AI build it as a live app.')}</span></span>
                </Link>
                <Link href={SIGN_UP} className="home-card">
                  <i className="home-chat" aria-hidden="true"><span>{t('Is the analyst role still open?')}</span><span>{t('Yes. Can we talk on Tuesday?')}</span></i>
                  <span className="home-card-text"><strong>{t('Messages')}</strong><span>{t('Talk to members and recruiters directly.')}</span></span>
                </Link>
                <Link href={SIGN_UP} className="home-card">
                  <i className="home-rings" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <b key={i} style={{ '--i': i } as CSSProperties} />)}</i>
                  <span className="home-card-text"><strong>{t('Private report link')}</strong><span>{t('Share your evidence with people you choose, then switch the link off.')}</span></span>
                </Link>
              </Reveal>
            </div>
          </section>

          {parent && (
            <section className="home-about" id="about">
              <h2 className="home-display">{t('Built by {name}', { name: parent.name })}</h2>
              <p>{t(parent.description)}</p>
              <a href={parent.url} target="_blank" rel="noopener noreferrer" className="home-button" data-variant="secondary">{t('Visit {name}', { name: parent.name })}</a>
            </section>
          )}

          <Reveal as="section" className="home-final">
            <h2 className="home-display">{t('Let your work speak, with proof')}</h2>
            <div className="home-actions">
              <Link href={SIGN_UP} className="home-button">{t('Create your profile')}</Link>
              <Link href="/subscriptions" className="home-button" data-variant="secondary">{t('See pricing')}</Link>
            </div>
          </Reveal>
        </div>
      </main>

      <footer className="home-wrap home-footer">
        <nav aria-label={t('Footer')}>
          {FOOTER.map((group) => <div key={group.title}><h2>{t(group.title)}</h2>{group.links.map((link) => <Link key={link.label} href={link.href}>{t(link.label)}</Link>)}</div>)}
        </nav>
        <p className="home-legal">© {new Date().getFullYear()} {BRAND.name}{parent && <>{rich(t(', a {name} solution'), { name: <a href={parent.url} target="_blank" rel="noopener noreferrer" className="home-parent">{parent.name}</a> })}</>}</p>
      </footer>
    </div>
  );
}

export const getServerSideProps = async (ctx: GetServerSidePropsContext) => {
  const { data: { user } } = await createPagesServerClient(ctx).auth.getUser();
  return user ? { redirect: { destination: '/feed', permanent: false } } : { props: {} };
};
