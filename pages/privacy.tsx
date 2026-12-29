import { LegalSections, PublicPage, type LegalSection } from '@/components/PublicPage';
import { INVITATION_VALID_DAYS } from '@/lib/professionalInvitations';

const SECTIONS: LegalSection[] = [
  { heading: 'What we collect', items: [
    'Account details: your name, email address and the sign-in service you use.',
    'Profile details you add: headline, bio, photo, location, experience, education, skills and links.',
    'Activity: posts, comments, connections, messages, job applications and verification requests.',
    'GitHub figures, if you connect GitHub: your username, followers, public repositories and contributions.',
    'Identity checks: the result of a check, and any document you upload for review.',
  ] },
  { heading: 'How we use it', items: [
    'To show your profile to other members and to recruiters.',
    'To calculate your Trust Score. You can see what it is made of in your trust report.',
    'To send emails you ask for, such as verification requests and, if you turn it on, a daily summary.',
    'To keep the service safe, for example by limiting repeated requests and handling reports.',
  ] },
  { heading: 'Who else processes it', body: 'We use other companies to run the service. Each receives only what its part needs.', items: [
    'Supabase: database, sign-in and file storage.',
    'Vercel: hosting, and v0 for building Papos from the text you write.',
    'Didit: identity checks. You give your documents directly to Didit.',
    'Resend: sending emails.',
    'GitHub, LinkedIn and Google: only if you choose to connect or sign in with them.',
    'Apollo: professional details that recruiters look up.',
    'AI providers: recruiters’ search text and the candidate details needed to answer it.',
    'Wise or Stripe: payments. We do not store card numbers.',
  ] },
  { heading: 'Who can see your information', body: 'Signed-in members can see your profile, posts and Trust Score. A share link shows a shorter version to anyone who has it, until you withdraw it. Messages are visible to the people in the conversation. Uploaded identity documents are visible to you and our reviewers.' },
  { heading: 'If someone added or invited you', body: `Someone may enter your email address to ask you to confirm their experience, or a recruiting team may add you to its list. The invitation link works for ${INVITATION_VALID_DAYS} days. If a recruiting team added you, you can decline on the same page and those details are deleted.` },
  { heading: 'Your choices', items: [
    'Download a copy of your data in Settings, under Account and data.',
    'Correct your profile at any time.',
    'Ask for your account to be deleted on the same settings page.',
    'Block or report another member from their profile.',
  ] },
  { heading: 'Cookies', body: 'We use only the cookies needed to keep you signed in and to bring you back to the right page after signing in.' },
  { heading: 'Contact', body: 'Use the contact page and choose Privacy as the subject.' },
];

export default function PrivacyPage() {
  return <PublicPage english title="Privacy" description="What Trustedin stores about you, why, and what you can do about it."><LegalSections updated="27 December 2026" sections={SECTIONS} /></PublicPage>;
}
