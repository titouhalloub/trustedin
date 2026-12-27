import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';

/** A member's picture, or initials. The name is always written next to it, so it has no text of its own. */
export function UserAvatar({ name, src, className }: { name?: string | null; src?: string | null; className?: string }) {
  return (
    <Avatar className={className} aria-hidden>
      <AvatarImage src={src || undefined} alt="" />
      <AvatarFallback className="text-[0.8em]">{getInitials(name) || 'U'}</AvatarFallback>
    </Avatar>
  );
}
