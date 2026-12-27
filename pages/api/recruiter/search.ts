import { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { escapeLike, quoteFilterValue } from '@/lib/apiHelpers';

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method === 'GET') {
    const text = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 200) : '');
    const keywords = text(req.query.keywords), skills = text(req.query.skills), location = text(req.query.location);

    const supabase = createPagesServerClient({ req, res });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    let query = supabase.from('profiles').select('id, username, full_name, avatar_url, headline, bio, location, trust_score, badge_level');

    if (keywords) {
      const pattern = quoteFilterValue(`%${escapeLike(keywords)}%`);
      query = query.or(`full_name.ilike.${pattern},username.ilike.${pattern},bio.ilike.${pattern}`);
    }

    if (skills) query = query.contains('skills', skills.split(',').map((skill) => skill.trim()).filter(Boolean));

    if (location) query = query.ilike('location', `%${escapeLike(location)}%`);

    const { data, error } = await query.limit(50);

    if (error) {
      console.error('Error searching profiles:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }

    res.status(200).json(data);
  } else {
    res.setHeader('Allow', 'GET');
    res.status(405).end('Method Not Allowed');
  }
};

export default handler;
