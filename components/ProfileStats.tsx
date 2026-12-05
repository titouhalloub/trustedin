import Link from 'next/link';

interface ProfileStatsProps {
  profileId: string;
  following?: number | null;
  followers?: number | null;
  connections?: number | null;
  /** Connections are private to the two people involved, so only the owner can open the list. */
  isOwnProfile?: boolean;
}

const linkClass = 'flex items-center gap-1 rounded-md py-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const ProfileStats = ({ profileId, following, followers, connections, isOwnProfile }: ProfileStatsProps) => {
  const Count = ({ value, label }: { value?: number | null; label: string }) => (
    <>
      <span className="font-semibold text-foreground">{value || 0}</span>
      <span className="text-muted-foreground">{label}</span>
    </>
  );

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 mb-6">
      <Link href={`/people/${profileId}/following`} className={linkClass}>
        <Count value={following} label="Following" />
      </Link>
      <Link href={`/people/${profileId}/followers`} className={linkClass}>
        <Count value={followers} label="Followers" />
      </Link>
      {isOwnProfile ? (
        <Link href="/network?tab=connections" className={linkClass}>
          <Count value={connections} label="Connections" />
        </Link>
      ) : (
        <div className="flex items-center gap-1 py-1">
          <Count value={connections} label="Connections" />
        </div>
      )}
    </div>
  );
};
