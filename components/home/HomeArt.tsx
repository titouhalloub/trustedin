import Image from 'next/image';
import { BadgeCheck, Circle, Clock, FileCheck2, UserRound, UsersRound } from 'lucide-react';
import markLight from '@/assets/logo-mark.svg';
import markDark from '@/assets/logo-mark-dark.svg';

// Illustrations of the home page. The people, jobs and scores in them are made up, and labelled as examples.
const EXAMPLE_SCORE = 742;

export function HeroMark() {
  return (
    <div className="home-visual" aria-hidden="true">
      <div className="home-canvas">
        <svg className="home-dial" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="96" pathLength={1000} strokeDasharray="3 7" />
          <circle cx="100" cy="100" r="96" pathLength={1000} strokeDasharray={`${'3 7 '.repeat(Math.round(EXAMPLE_SCORE / 10))}0 1000`} />
        </svg>
        <Image src={markLight} alt="" width={256} height={256} priority className="home-mark dark:hidden" />
        <Image src={markDark} alt="" width={256} height={256} className="home-mark hidden dark:block" />
        <span className="home-example">Example score<br />{EXAMPLE_SCORE} of 1,000</span>
      </div>
    </div>
  );
}

const Confirmed = ({ children }: { children: string }) => <span className="home-status" data-ok=""><BadgeCheck aria-hidden />{children}</span>;

export function ClaimsArt() {
  return (
    <figure className="home-media" role="img" aria-label="Example profile: identity and one job are confirmed, one job is waiting for an answer and one skill is self-reported.">
      <div className="home-art" aria-hidden="true">
        <div className="home-panel home-claims">
          <small className="home-tag">Example profile</small>
          <div><span><b>Identity</b><small>Document check</small></span><Confirmed>Confirmed</Confirmed></div>
          <div><span><b>Product designer</b><small>2021 to 2024</small></span><Confirmed>Confirmed by email</Confirmed></div>
          <div><span><b>Junior designer</b><small>2019 to 2021</small></span><span className="home-status"><Clock aria-hidden />Waiting for an answer</span></div>
          <div><span><b>User research</b><small>Skill</small></span><span className="home-status"><Circle aria-hidden />Self-reported</span></div>
        </div>
      </div>
    </figure>
  );
}

export function StepsArt() {
  return (
    <figure className="home-media" role="img" aria-label="First you confirm your identity, then people confirm your work, then you share the report.">
      <div className="home-art home-flow" aria-hidden="true">
        <div className="home-panel"><UserRound /><b>You</b><small>Identity check</small></div><i />
        <div className="home-panel"><UsersRound /><b>Your manager</b><small>Confirms a job</small></div><i />
        <div className="home-panel"><FileCheck2 /><b>Your report</b><small>Private link</small></div>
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
  return (
    <figure className="home-media" role="img" aria-label="Example hiring board with the stages Shortlist, Interview and Placed. Each candidate card shows a Trust Score.">
      <div className="home-art" aria-hidden="true">
        <small className="home-tag">Example board</small>
        <div className="home-board">
          {BOARD.map((column) => (
            <div key={column.stage}><b>{column.stage}</b>
              {column.people.map(([role, score]) => <div className="home-panel" key={score}><span>{role}</span><small>Score {score}</small></div>)}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}
