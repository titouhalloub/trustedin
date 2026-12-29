import Link from 'next/link';
import { useVisitorT } from '@/components/platform/visitor';

interface ProfileStatsProps {
  profileId: string;
  following?: number | null;
  followers?: number | null;
  connections?: number | null;
  /** Connections are private to the two people involved, so only the owner can open the list. */
  isOwnProfile?: boolean;
}

export function ProfileStats({ profileId, following, followers, connections, isOwnProfile }: ProfileStatsProps) {
  const { t, num } = useVisitorT();
  const items = [
    { label: t('Followers'), value: followers, href: `/people/${profileId}/followers` },
    { label: t('Following'), value: following, href: `/people/${profileId}/following` },
    { label: t('Connections'), value: connections, href: isOwnProfile ? '/network?tab=connections' : null },
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {items.map(({ label, value, href }) => {
        const text = <><span className="font-semibold tabular-nums text-foreground">{num(value || 0)}</span> <span className="text-muted-foreground">{label}</span></>;
        return <li key={label}>{href ? <Link href={href} className="inline-block py-1 hover:underline">{text}</Link> : <span className="inline-block py-1">{text}</span>}</li>;
      })}
    </ul>
  );
}
