import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { PlatformPage, useT } from '@/components/platform/kit';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';

type Card = { href: string; title: string; text: string };

const CARDS: Card[] = [
  { href: '/settings/verification', title: 'Confirm your identity', text: 'Check your identity document once to raise the limit on your Trust Score.' },
  { href: '/settings/share', title: 'Share your verified profile', text: 'Create a link a client can open, in English or French, and revoke it any time.' },
  { href: '/settings/verification-inbox', title: 'Verification inbox', text: 'Requests from other members asking you to verify their experience.' },
  { href: '/settings/my-requests', title: 'My verification requests', text: 'Requests you sent and where each one stands.' },
  { href: '/settings/preferences', title: 'What I want and what I agree to', text: 'The job you want, and who may use your skills.' },
  { href: '/trust-report', title: 'Trust report', text: 'The evidence behind your trust score.' },
  { href: '/settings/org-requests', title: 'Organization requests', text: 'Accept or decline organizations that want to link with your profile.' },
  { href: '/settings/account', title: 'Account and data', text: 'Email summary, blocked members, your data and account deletion.' },
  { href: '/org', title: 'Organization', text: 'Import candidates, run a hiring board and issue partner credentials.' },
];

export default function SettingsHome() {
  const { t } = useT();
  const user = useUser();
  const supabase = useSupabaseClient();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle().then(({ data }) => setIsAdmin(data?.role === 'admin'));
  }, [user, supabase]);

  const cards = isAdmin ? [...CARDS, { href: '/admin/partners', title: 'Partner approvals (admin)', text: 'Approve organizations that may issue credentials.' }, { href: '/admin/reports', title: 'Reports (admin)', text: 'Reports from members and account deletion requests.' }] : CARDS;
  return (
    <PlatformPage title={t('Settings')}>
      <ul className="overflow-hidden rounded-md bg-card shadow-card">
        {cards.map((c) => (
          <li key={c.href} className="border-b last:border-b-0">
            <Link href={c.href} className="flex items-center gap-4 px-4 py-4 hover:bg-accent sm:px-5">
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{t(c.title)}</span><span className="mt-0.5 block text-sm text-muted-foreground">{t(c.text)}</span></span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ul>
    </PlatformPage>
  );
}
