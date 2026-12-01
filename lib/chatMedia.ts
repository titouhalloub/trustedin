const LEGACY_PUBLIC_MARKER = '/storage/v1/object/public/chat_media/';

/**
 * Returns the object path inside the private `chat_media` bucket, or null when the
 * stored value does not point at chat media. Older messages store a public URL,
 * newer ones store the path.
 */
export function chatMediaPath(value?: string | null): string | null {
  if (!value) return null;
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    const index = value.indexOf(LEGACY_PUBLIC_MARKER);
    if (index < 0) return null;
    try {
      path = decodeURI(value.slice(index + LEGACY_PUBLIC_MARKER.length));
    } catch {
      return null;
    }
  }
  return path.startsWith('chat_media/') ? path : null;
}
