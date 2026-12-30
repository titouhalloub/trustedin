import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { claimAnswers } from '@/lib/claimAnswers';

// A verifier who later creates an account (confirmed email) takes ownership of the confirmations
// they gave by email and receives the credits that were waiting for them.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const supabase = createPagesServerClient({ req, res });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) return res.status(401).json({ error: 'Sign in first.' });
  if (!user.email_confirmed_at) return res.status(403).json({ error: 'Confirm your email address first.' });

  try {
    return res.status(200).json(await claimAnswers(user));
  } catch (error) {
    console.error('claim_email_verifications failed:', error);
    return res.status(500).json({ error: 'Could not link your confirmations.' });
  }
}
