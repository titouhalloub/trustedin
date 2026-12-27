// pages/api/papo/generate-pro.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { v0 } from 'v0-sdk';
import { requireOrgUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const CREDIT_COST = 5;
const MAX_PROMPT = 4000;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
  if (prompt.length > MAX_PROMPT) return res.status(400).json({ error: `Keep the prompt under ${MAX_PROMPT} characters.` });

  // Set once the credits are taken, cleared once the Papo is saved. Anything that fails in between gives them back.
  let charge: string | null = null;
  const refund = async () => {
    if (!charge) return;
    const { error } = await createSupabaseAdminClient().rpc('papo_charge_refund', { p_charge: charge });
    if (error) console.error('Papo refund failed for charge', charge, error.message);
    charge = null;
  };

  try {
    const ctx = await requireOrgUser(req, res);
    if (!ctx) return;
    const { user, admin } = ctx;
    const supabase = createPagesServerClient({ req, res });
    if (!(await enforceRateLimit(admin, res, { action: 'papo-pro', userId: user.id, max: 10, windowSeconds: 3600 }))) return;

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .single();
    if (profileError || !profile) return res.status(404).json({ error: 'Profile not found.' });

    // Take the credits first, in one locked step, so parallel requests cannot spend the same balance twice.
    const { data: chargeId, error: chargeError } = await admin.rpc('papo_charge_start', { p_user: user.id, p_amount: CREDIT_COST });
    if (chargeError?.message?.includes('INSUFFICIENT_CREDITS')) {
      return res.status(403).json({ error: `Insufficient credits. This action costs ${CREDIT_COST} credits.` });
    }
    if (chargeError || !chargeId) {
      console.error('Papo charge failed:', chargeError?.message);
      return res.status(503).json({ error: 'Live App Papos are unavailable right now. You have not been charged.' });
    }
    charge = chargeId as string;

    // Create the v0 chat. This returns within a few seconds; the app itself is built in the background.
    const chat = await v0.chats.create({
      message: prompt,
      chatPrivacy: 'public',
    });

    if (!chat || typeof chat !== 'object' || !('id' in chat)) {
      await refund();
      return res.status(502).json({ error: 'The app builder did not answer. You have not been charged.' });
    }
    const chatDetail = chat as {
      id: string;
      webUrl?: string;
      name?: string;
      title?: string;
    };

    const ownTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const headline = ownTitle || chatDetail.name || chatDetail.title || 'Untitled Papo';
    const slugBase = headline
      .toLowerCase()
      .replace(/ /g, '-')
      .replace(/[^\w-]+/g, '')
      .slice(0, 60) || 'papo';
    const slug = `${slugBase}-${Date.now().toString(36)}`;

    // Insert papo row with external_url = null (pending).
    // Status is tracked by whether external_url is populated.
    const { data: papo, error: insertError } = await supabase
      .from('papo')
      .insert({
        user_id: user.id,
        title: headline,
        prompt_used: prompt,
        ai_generated_content: null,
        slug,
        engine: 'v0',
        external_url: null,               // ← set later by status route
        external_project_id: chatDetail.id,
        preview_image_url: null,
        visibility: 'public',
        metadata: {
          headline,
          description: prompt.slice(0, 200),
          tags: [],
        },
      })
      .select()
      .single();

    if (insertError || !papo) {
      console.error('Papo insert failed:', insertError);
      await refund();
      return res.status(500).json({ error: 'Could not save the Papo. You have not been charged.' });
    }

    // Without this link a failed build could not be refunded, so it is tried more than once.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const { error: linkError } = await admin.rpc('papo_charge_link', { p_charge: charge, p_papo: String(papo.id), p_chat: chatDetail.id });
      if (!linkError) break;
      console.error(`Could not link charge ${charge} to Papo ${papo.id} (attempt ${attempt}):`, linkError.message);
    }
    charge = null;

    return res.status(200).json({
      papoId: papo.id,
      chatId: chatDetail.id,
      redirectTo: `/papo/${profile.username}/${slug}`,
      status: 'pending',
    });
  } catch (error: any) {
    console.error('generate-pro error:', error?.message);
    await refund();
    return res.status(500).json({ error: 'Failed to create Papo. You have not been charged.' });
  }
}
