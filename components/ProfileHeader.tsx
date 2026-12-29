import type { ReactNode } from 'react';
import { CalendarDays, Camera, Link as LinkIcon, MapPin } from 'lucide-react';
import { ProfileStats } from '@/components/ProfileStats';
import { UserAvatar } from '@/components/UserAvatar';
import { VerifiedMark } from '@/components/VerifiedMark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { isHttpUrl } from '@/lib/url';
import type { Profile } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

interface ProfileHeaderProps {
  profile: Profile;
  isOwnProfile?: boolean;
  onEditAvatar?: () => void;
  onEditBanner?: () => void;
  /** Buttons under the name. */
  actions?: ReactNode;
}

/** Cover, picture, name and facts of a member. Used for your own profile and for other people's. */
export function ProfileHeader({ profile, isOwnProfile, onEditAvatar, onEditBanner, actions }: ProfileHeaderProps) {
  const { t, month } = useVisitorT();
  const joined = month(profile.created_at, true);
  return (
    <Card className="overflow-hidden">
      <div className="relative h-32 border-b bg-muted sm:h-44">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {profile.banner_url && <img src={profile.banner_url} alt="" className="h-full w-full object-cover" />}
        {isOwnProfile && <Button size="sm" variant="outline" className="absolute end-3 top-3" onClick={onEditBanner}><Camera className="me-2 h-4 w-4" />{t('Change cover')}</Button>}
      </div>
      <div className="px-4 pb-5 sm:px-6">
        <div className="relative -mt-12 w-fit">
          <UserAvatar name={profile.full_name} src={profile.avatar_url} className="h-24 w-24 text-3xl ring-4 ring-card" />
          {isOwnProfile && <Button size="icon" variant="outline" className="absolute -bottom-1 -end-1 h-8 w-8 rounded-full" aria-label={t('Change your picture')} onClick={onEditAvatar}><Camera className="h-4 w-4" /></Button>}
        </div>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.48px]"><span className="break-words">{profile.full_name || t('Member')}</span><VerifiedMark level={profile.verification_level} className="h-5 w-5" /></h1>
            {profile.username && <p className="text-sm text-muted-foreground"><bdi>@{profile.username}</bdi></p>}
            {profile.headline && <p className="mt-1 text-sm"><bdi>{profile.headline}</bdi></p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
        {(profile.bio || isOwnProfile) && <p dir="auto" className={`mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 ${profile.bio ? '' : 'text-muted-foreground'}`}>{profile.bio || t('Add a short introduction so people know who you are.')}</p>}
        <ul className="mb-3 mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted-foreground">
          {profile.location && <li className="flex items-center gap-1.5"><MapPin aria-hidden className="h-4 w-4" />{profile.location}</li>}
          {profile.website && isHttpUrl(profile.website) && (
            <li className="flex min-w-0 items-center gap-1.5"><LinkIcon aria-hidden className="h-4 w-4 shrink-0" /><a href={profile.website} target="_blank" rel="noopener noreferrer nofollow" className="truncate text-link hover:underline">{profile.website.replace(/^https?:\/\//, '')}</a></li>
          )}
          {joined && <li className="flex items-center gap-1.5"><CalendarDays aria-hidden className="h-4 w-4" />{t('Joined {month}', { month: joined })}</li>}
        </ul>
        <ProfileStats profileId={profile.id} following={profile.following_count} followers={profile.followers_count} connections={profile.connections_count} isOwnProfile={isOwnProfile} />
      </div>
    </Card>
  );
}
