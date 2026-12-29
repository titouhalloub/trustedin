import Image from 'next/image';
import { BadgeCheck, Circle, Clock, FileCheck2, UserRound, UsersRound } from 'lucide-react';
import { Reveal, m } from '@/components/motion';
import { useVisitorT } from '@/components/platform/visitor';
import markLight from '@/assets/logo-mark.svg';
import markDark from '@/assets/logo-mark-dark.svg';

// Illustrations of the home page. The people, jobs and scores in them are made up, and labelled as examples.
const EXAMPLE_SCORE = 742;

export function HeroMark() {
  const { t } = useVisitorT();
  return (
    <div className="home-visual" aria-hidden="true">
      <div className="home-canvas">
        <svg className="home-dial" viewBox="0 0 200 200">
          <mask id="home-dial-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><m.circle cx="100" cy="100" r="96" style={{ stroke: '#fff', strokeWidth: 9 }} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: 'easeOut' }} /></mask>
          <circle cx="100" cy="100" r="96" pathLength={1000} strokeDasharray="3 7" />
          <circle mask="url(#home-dial-mask)" cx="100" cy="100" r="96" pathLength={1000} strokeDasharray={`${'3 7 '.repeat(Math.round(EXAMPLE_SCORE / 10))}0 1000`} />
        </svg>
        <Image src={markLight} alt="" width={256} height={256} priority className="home-mark dark:hidden" />
        <Image src={markDark} alt="" width={256} height={256} className="home-mark hidden dark:block" />
        <span className="home-example">{t('Example score')}<br />{t('{n} of 1,000', { n: EXAMPLE_SCORE })}</span>
      </div>
    </div>
  );
}

const Confirmed = ({ children }: { children: string }) => <span className="home-status" data-ok=""><BadgeCheck aria-hidden />{children}</span>;

export function ClaimsArt() {
  const { t } = useVisitorT();
  return (
    <figure className="home-media" role="img" aria-label={t('Example profile: identity and one job are confirmed, one job is waiting for an answer and one skill is self-reported.')}>
      <div className="home-art" aria-hidden="true">
        <div className="home-panel home-claims">
          <small className="home-tag">{t('Example profile')}</small>
          <Reveal index={1} distance={10}><span><b>{t('Identity')}</b><small>{t('Document check')}</small></span><Confirmed>{t('Confirmed')}</Confirmed></Reveal>
          <Reveal index={2} distance={10}><span><b>{t('Product designer')}</b><small>{t('2021 to 2024')}</small></span><Confirmed>{t('Confirmed by email')}</Confirmed></Reveal>
          <Reveal index={3} distance={10}><span><b>{t('Junior designer')}</b><small>{t('2019 to 2021')}</small></span><span className="home-status"><Clock aria-hidden />{t('Waiting for an answer')}</span></Reveal>
          <Reveal index={4} distance={10}><span><b>{t('User research')}</b><small>{t('Skill')}</small></span><span className="home-status"><Circle aria-hidden />{t('Self-reported')}</span></Reveal>
        </div>
      </div>
    </figure>
  );
}

export function StepsArt() {
  const { t } = useVisitorT();
  return (
    <figure className="home-media" role="img" aria-label={t('First you confirm your identity, then people confirm your work, then you share the report.')}>
      <div className="home-art home-flow" aria-hidden="true">
        <Reveal index={1} distance={12} className="home-panel"><UserRound /><b>{t('You')}</b><small>{t('Identity check')}</small></Reveal><i />
        <Reveal index={3} distance={12} className="home-panel"><UsersRound /><b>{t('Your manager')}</b><small>{t('Confirms a job')}</small></Reveal><i />
        <Reveal index={5} distance={12} className="home-panel"><FileCheck2 /><b>{t('Your report')}</b><small>{t('Private link')}</small></Reveal>
      </div>
    </figure>
  );
}

const BOARD = [
  { stage: 'Shortlist', people: [['Data analyst', 688], ['Data engineer', 731]] },
  { stage: 'Interview', people: [['BI developer', 804]] },
  { stage: 'Placed', people: [['Data analyst', 772]] },
] as const;

export function BoardArt() {
  const { t } = useVisitorT();
  return (
    <figure className="home-media" role="img" aria-label={t('Example hiring board with the stages Shortlist, Interview and Placed. Each candidate card shows a Trust Score.')}>
      <div className="home-art" aria-hidden="true">
        <small className="home-tag">{t('Example board')}</small>
        <div className="home-board">
          {BOARD.map((column, place) => (
            <div key={column.stage}><b>{t(column.stage)}</b>
              {column.people.map(([role, score], index) => <Reveal index={place * 2 + index} distance={12} className="home-panel" key={score}><span>{t(role)}</span><small>{t('Score {n}', { n: score })}</small></Reveal>)}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}
