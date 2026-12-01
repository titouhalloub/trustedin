const PUBLIC_MARKER = '/storage/v1/object/public/chat_media/';
// chat_media/<conversation id>/<file>, with nothing a URL parser would reinterpret.
const CHAT_MEDIA_PATH = /^chat_media\/[A-Za-z0-9-]+\/([^/\\?#\u0000-\u001f\u007f]+)$/;
const DOT_SEGMENT = /^(\.|%2e){1,2}$/i;

/**
 * Returns the object path inside the `chat_media` bucket, or null when the stored
 * value does not point at chat media. Messages store the public-URL form (or a bare
 * path); only the path is ever used, to request a temporary link.
 */
export function chatMediaPath(value?: string | null): string | null {
  if (!value) return null;
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    const index = value.indexOf(PUBLIC_MARKER);
    if (index < 0) return null;
    try {
      path = decodeURI(value.slice(index + PUBLIC_MARKER.length));
    } catch {
      return null;
    }
  }
  const file = CHAT_MEDIA_PATH.exec(path)?.[1];
  // Dot segments would be collapsed in the storage URL and could leave the bucket.
  if (!file || DOT_SEGMENT.test(file.trim())) return null;
  return path;
}
