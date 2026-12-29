import Link from 'next/link';
import { UserAvatar } from '@/components/UserAvatar';
import { VerifiedMark } from '@/components/VerifiedMark';
import { Card, CardContent } from '@/components/ui/card';
import type { Profile } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

/** Short summary of the signed-in member, shown beside the feed. */
export function Header({ profile }: { profile: Profile }) {
  const { t } = useVisitorT();
  const facts = [
    { label: t('Trust Score'), value: profile.trust_score, href: '/trust-report' },
    { label: t('Credits'), value: profile.credits, href: '/subscriptions' },
  ];
  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <Link href="/profile" className="flex items-center gap-3 rounded-md">
          <UserAvatar name={profile.full_name} src={profile.avatar_url} className="h-11 w-11" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold">{profile.full_name || t('Your profile')}</span><VerifiedMark level={profile.verification_level} /></span>
            <span className="block truncate text-[13px] text-muted-foreground">{profile.headline || t('Add a headline to your profile')}</span>
          </span>
        </Link>
        <dl className="mt-4 grid grid-cols-2 divide-x rounded-md border rtl:divide-x-reverse">
          {facts.map((fact) => (
            <Link key={fact.label} href={fact.href} className="px-3 py-2 hover:bg-accent"><dt className="text-xs text-muted-foreground">{fact.label}</dt><dd className="text-lg font-semibold tabular-nums">{(fact.value ?? 0).toLocaleString('en')}</dd></Link>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
