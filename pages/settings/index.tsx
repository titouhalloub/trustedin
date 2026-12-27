import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';

type Card = { href: string; title: string; text: string };

const CARDS: Card[] = [
  { href: '/settings/share', title: 'Share your verified profile', text: 'Create a link a client can open, in English or French, and revoke it any time.' },
  { href: '/settings/verification-inbox', title: 'Verification inbox', text: 'Requests from other members asking you to verify their experience.' },
  { href: '/settings/my-requests', title: 'My verification requests', text: 'Requests you sent and where each one stands.' },
  { href: '/trust-report', title: 'Trust report', text: 'The evidence behind your trust score.' },
  { href: '/settings/org-requests', title: 'Organization requests', text: 'Accept or decline organizations that want to link with your profile.' },
  { href: '/settings/account', title: 'Account and data', text: 'Email summary, blocked members, your data and account deletion.' },
  { href: '/org', title: 'Organization', text: 'Import candidates, run a hiring board and issue partner credentials.' },
];

export default function SettingsHome() {
  const user = useUser();
  const supabase = useSupabaseClient();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle().then(({ data }) => setIsAdmin(data?.role === 'admin'));
  }, [user, supabase]);

  const cards = isAdmin ? [...CARDS, { href: '/admin/partners', title: 'Partner approvals (admin)', text: 'Approve organizations that may issue credentials.' }, { href: '/admin/reports', title: 'Reports (admin)', text: 'Reports from members and account deletion requests.' }] : CARDS;
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-2xl font-semibold">Settings</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="rounded-lg border bg-white p-4 hover:border-blue-400">
            <h2 className="mb-1 font-semibold">{c.title}</h2>
            <p className="text-sm text-gray-600">{c.text}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
