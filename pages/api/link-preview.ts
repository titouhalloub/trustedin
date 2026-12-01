import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { getPreviewFromContent } from 'link-preview-js';
import { fetchPublicPage } from '@/lib/safeFetch';
import { isHttpUrl } from '@/lib/url';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const supabase = createPagesServerClient({ req, res });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const { url } = req.query;
  if (typeof url !== 'string' || url.length > 2048 || !isHttpUrl(url)) {
    return res.status(400).json({ error: 'A valid URL parameter is required.' });
  }

  try {
    const page = await fetchPublicPage(url);
    const preview: any = await getPreviewFromContent({
      url: page.url,
      headers: { 'content-type': page.contentType },
      data: page.body,
    });

    if (!preview?.title) {
      return res.status(404).json({ error: 'Could not generate a preview for this link.' });
    }

    const image = [...(preview.images || []), ...(preview.favicons || [])].find(
      (candidate: unknown) => typeof candidate === 'string' && isHttpUrl(candidate),
    );

    return res.status(200).json({
      url: page.url,
      title: preview.title,
      description: preview.description || '',
      image: image || '',
    });
  } catch {
    // The reason is deliberately not returned: it could reveal what the server can reach.
    return res.status(422).json({ error: 'Could not generate a preview for this link.' });
  }
}
