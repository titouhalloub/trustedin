import { useCallback, useRef, useState } from 'react';

export type LinkPreviewData = { url: string; title: string; description: string; image: string };

/**
 * Link previews are opt-in: nothing from an unsent draft leaves the browser until
 * the sender asks for a preview.
 */
export function useLinkPreview(draft: string, disabled: boolean) {
  const url = disabled ? null : draft.match(/https?:\/\/[^\s]+/)?.[0] ?? null;
  const [result, setResult] = useState<{ forUrl: string; data: LinkPreviewData } | null>(null);
  const [loading, setLoading] = useState(false);
  const wanted = useRef<string | null>(null);

  const request = useCallback(async () => {
    if (!url) return;
    wanted.current = url;
    setLoading(true);
    try {
      const response = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
      if (response.ok) {
        const data = await response.json();
        if (wanted.current === url) setResult({ forUrl: url, data });
      }
    } catch (error) {
      console.error('Failed to fetch link preview:', error);
    } finally {
      setLoading(false);
    }
  }, [url]);

  const clear = useCallback(() => {
    wanted.current = null;
    setResult(null);
  }, []);

  const linkPreview = result && result.forUrl === url ? result.data : null;
  return { url, linkPreview, loading, request, clear };
}
