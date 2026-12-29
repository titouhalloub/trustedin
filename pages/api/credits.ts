import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema, isUuid } from '@/lib/apiHelpers';
import { startChat } from '@/lib/startChat';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const CREDIT_REWARD_FOR_VERIFICATION = 5;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const supabase = createPagesServerClient({ req, res });
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { action } = req.body || {};

  try {
    if (action === 'spend_outreach') {
      const target = req.body?.target_user_id;
      if (!isUuid(target)) return res.status(400).json({ error: 'Choose a member first.' });
      const { status, ...answer } = await startChat(createSupabaseAdminClient(), supabase, user.id, target);
      return res.status(status).json(answer);
    }

    if (action === 'earn_verification') {
      // Only admins may award this reward; otherwise any signed-in user could mint credits.
      const { data: caller } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (caller?.role !== 'admin') {
        return res.status(403).json({ error: 'Only admins can record a verification reward.' });
      }

      // The user performing the verification (the one logged in) gets the reward.
      const verifierId = user.id;

      const { data, error } = await createSupabaseAdminClient().rpc('handle_credit_transaction', {
        p_user_id: verifierId,
        p_amount: CREDIT_REWARD_FOR_VERIFICATION,
        p_reason: 'verification_reward',
      });

      if (error) throw error;

      return res.status(200).json({ success: true, new_balance: data });
    }

    return res.status(400).json({ error: 'Invalid action specified.' });

  } catch (error: any) {
    console.error('Credit transaction failed:', error);
    if (isMissingSchema(error)) return res.status(503).json({ error: 'Credits are being updated. Please try again shortly.' });
    return res.status(500).json({ error: 'An internal server error occurred.' });
  }
}