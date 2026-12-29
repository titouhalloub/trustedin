import { LegalSections, PublicPage, type LegalSection } from '@/components/PublicPage';

const SECTIONS: LegalSection[] = [
  { heading: 'Your account', body: 'Give correct information, use one account for yourself and keep your sign-in details private. You are responsible for what is done with your account.' },
  { heading: 'Be truthful', body: 'Trust is the point of this service. Do not invent experience, impersonate someone, confirm something you do not know to be true, or answer your own verification requests.' },
  { heading: 'What is not allowed', items: [
    'Spam, scams, harassment or hateful content.',
    'Jobs that do not exist or that ask applicants for money.',
    'Collecting members’ details in bulk or using them for anything other than networking or hiring.',
    'Trying to get around limits, payments or security.',
  ] },
  { heading: 'What the Trust Score means', body: 'The Trust Score summarises the evidence on a profile. It is not a guarantee about a person and should not be the only reason for a hiring decision.' },
  { heading: 'Your content', body: 'What you post stays yours. You allow us to store and show it so that the service can work. Other members can see what you publish.' },
  { heading: 'Paid plans and credits', body: 'Prices are shown on the pricing page. Plans are switched on by our team after your payment arrives. Credits are used for some actions; if building a Papo fails, its credits are returned.' },
  { heading: 'Jobs from other sites', body: 'Some jobs are collected from other job boards. We link to the original and do not check each employer.' },
  { heading: 'Reports and closing accounts', body: 'We may remove content or close accounts that break these terms. You can ask for your own account to be deleted in Settings.' },
  { heading: 'Availability', body: 'We work to keep the service running and correct, but cannot promise that it will never be interrupted or contain mistakes.' },
];

export default function TermsPage() {
  return <PublicPage english title="Terms of use" description="The rules for using Trustedin."><LegalSections updated="27 December 2026" sections={SECTIONS} /></PublicPage>;
}
