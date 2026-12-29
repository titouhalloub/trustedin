// lib/utils.ts
import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The design system's type styles set a size, not a colour.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: [(value: string) => /^(heading|copy|label|button)-\d+(-mono)?$/.test(value)] }] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const getInitials = (name?: string | null) => {
  return (name || '').split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2);
};

export const transformRawPost = (p: any, currentUserId: string) => {
  return {
    ...p,
    likes: p.likes?.[0]?.count || 0,
    comments: p.comments?.[0]?.count || 0,
    shares: p.shares?.[0]?.count || 0,
    hasImage: p.media_urls && p.media_urls.length > 0,
    user_has_liked: p.user_likes?.some((like: { user_id: string }) => like.user_id === currentUserId),
    post_comments: p.post_comments || [],
  };
};
