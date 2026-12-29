import { Enter } from '@/components/motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn, getInitials } from '@/lib/utils';
import Image from 'next/image';
import React from 'react';
import { Forward } from 'lucide-react';
import { isHttpUrl } from '@/lib/url';
import { useChatMediaUrl } from './useChatMediaUrl';
import { chatMediaPath } from '@/lib/chatMedia';
import { useVisitorT } from '@/components/platform/visitor';

interface SenderProfile {
  id: string;
  full_name: string;
  avatar_url: string;
  badge_level?: string; // Add badge level to profile
}

export interface MessageType {
  id: string | number;
  content: string;
  sender_id: string;
  sender: SenderProfile | null;
  media_url?: string;
  media_type?: string;
  link_preview?: {
    url: string;
    title: string;
    description: string;
    image: string;
  } | null;
}

interface MessageProps {
  message: MessageType;
  isCurrentUser: boolean;
  onForward?: (message: MessageType) => void;
}

interface LinkPreviewProps {
  preview: MessageType['link_preview'];
}

// LinkPreview should be a standalone component defined outside of Message.
const LinkPreview = ({ preview }: LinkPreviewProps) => {
  // Don't render anything if there's no URL or title
  if (!preview?.url || !preview?.title || !isHttpUrl(preview.url)) {
    return null;
  }

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 block overflow-hidden rounded-md border bg-card text-card-foreground transition hover:bg-muted"
    >
      {preview.image && (
        <div className="relative w-full aspect-video bg-muted">
          <Image
            src={preview.image}
            alt={preview.title}
            fill
            className="object-cover"
          />
        </div>
      )}
      <div className="p-3">
        <p className="font-semibold text-sm truncate">{preview.title}</p>
        {preview.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {preview.description}
          </p>
        )}
        <p className="mt-1 text-xs text-link truncate">{preview.url}</p>
      </div>
    </a>
  );
};

export function Message({ message, isCurrentUser, onForward }: MessageProps) {
  const { t } = useVisitorT();
  const { sender, link_preview: preview } = message;
  const mediaUrl = useChatMediaUrl(message.media_url);
  const hasMedia = chatMediaPath(message.media_url) !== null;

  // Function to detect URLs and remove them if preview exists
  const renderMessageText = (text: string, hasPreview: boolean) => {
    if (hasPreview) {
      // Remove any URLs from the text if we’re showing a preview card
      return text.replace(/https?:\/\/[^\s]+/g, "").trim();
    }
    return text;
  };

  const forwardButton = onForward && (
    <button
      type="button"
      aria-label={t('Forward message')}
      title={t('Forward')}
      onClick={() => onForward(message)}
      className="self-center rounded-full p-1.5 text-muted-foreground hover:bg-muted focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
    >
      <Forward className="h-4 w-4" />
    </button>
  );

  return (
    <Enter className={`group flex items-start gap-2 ${isCurrentUser ? "justify-end" : "justify-start"} mb-2`}>
      {isCurrentUser && forwardButton}
      {!isCurrentUser && sender && (
        <Avatar className="h-8 w-8 self-start">
          <AvatarImage src={sender.avatar_url ?? undefined} alt={sender.full_name} />
          <AvatarFallback>{getInitials(sender.full_name)}</AvatarFallback>
        </Avatar>
      )}
      <div className={`max-w-[80%] sm:max-w-md rounded-xl text-sm leading-5 ${isCurrentUser ? "bg-primary text-primary-foreground" : "bg-card shadow-card"}`}>
        <div className="px-3.5 py-2">
          {!isCurrentUser && sender?.full_name && (
            <div className="flex items-center gap-2 mb-1">
              <p className="text-xs font-semibold">{sender.full_name}</p>
              {sender.badge_level && sender.badge_level !== 'Newcomer' && (
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted">{sender.badge_level}</span>
              )}
            </div>
          )}

          {/* ✅ Cleaned message text */}
          {renderMessageText(message.content, !!preview) && (
            <p dir="auto" className="whitespace-pre-wrap break-words">
              {renderMessageText(message.content, !!preview)}
            </p>
          )}

          {/* ✅ File attachments. Space is kept while the link loads so scrolling stays put. */}
          {hasMedia && message.media_type === "file" && (
            <a
              href={mediaUrl ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!mediaUrl}
              className={`mt-2 flex items-center gap-2 rounded-md px-3 py-2 text-sm ${isCurrentUser ? "bg-primary-foreground/15" : "bg-muted"}`}
            >
              {mediaUrl ? t('Open the file') : t('Loading the file…')}
            </a>
          )}

          {/* ✅ Uploaded image preview */}
          {hasMedia && message.media_type === "image" && (
            <a
              href={mediaUrl ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="block mt-2 w-48 h-48 rounded-lg overflow-hidden bg-background/50"
            >
              {/* A plain img keeps private media out of the shared image optimizer cache. */}
              {mediaUrl && <img src={mediaUrl} alt={t('Picture in this message')} className="w-48 h-48 object-cover rounded-lg" />}
            </a>
          )}

          {/* ✅ Link preview always shown under text */}
          {preview && <LinkPreview preview={preview} />}
        </div>
      </div>
      {!isCurrentUser && forwardButton}
    </Enter>
  );
}
