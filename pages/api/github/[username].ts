import type { NextApiRequest, NextApiResponse } from 'next';
import { requireUser } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { username } = req.query;

  if (!username || typeof username !== 'string' || !/^[a-z\d-]{1,39}$/i.test(username)) {
    return res.status(400).json({ error: "Invalid username" });
  }

  try {
    const response = await fetch(`https://api.github.com/users/${username}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      return res.status(response.status).json({ error: "GitHub fetch failed" });
    }
    const data = await response.json();
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: "Server error" });
  }
}
