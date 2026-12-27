import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // This used to answer "sent" without sending anything. Real requests go through /api/verifications/professional/request.
  res.status(410).json({ error: 'Use /api/verifications/professional/request.' });
}