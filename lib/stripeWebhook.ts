import type { NextApiRequest, NextApiResponse } from 'next';
import { buffer } from 'micro';
import Stripe from 'stripe';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

/** Records the referral commission when a referred member subscribes. Safe to run twice for the same event. */
async function recordCommission(session: Stripe.Checkout.Session) {
  const referralId = session.metadata?.referral_id;
  const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  if (!referralId || !subscriptionId) return;
  const { error } = await createSupabaseAdminClient().from('referrals')
    .update({ stripe_subscription_id: subscriptionId, commission_status: 'unpaid' })
    .eq('id', referralId).is('stripe_subscription_id', null);
  if (error) throw error;
}

export async function handleStripeWebhook(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end('Method Not Allowed'); }
  const secretKey = process.env.STRIPE_SECRET_KEY, webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) return res.status(503).json({ error: 'Stripe is not configured.' });

  let event: Stripe.Event;
  try {
    event = new Stripe(secretKey).webhooks.constructEvent(await buffer(req), String(req.headers['stripe-signature'] || ''), webhookSecret);
  } catch (error: any) {
    console.error('Stripe signature check failed:', error?.message);
    return res.status(400).json({ error: 'Invalid signature.' });
  }

  try {
    // Turning a payment into an active plan is not automated yet: an admin activates plans on /admin/subscriptions.
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      console.info(`Stripe checkout ${session.id} completed for member ${session.client_reference_id}. The plan must be activated by an admin.`);
      await recordCommission(session);
    }
    return res.status(200).json({ received: true });
  } catch (error: any) {
    // Any answer other than 2xx makes Stripe send the event again.
    console.error('Stripe event could not be processed:', event.id, error?.message);
    return res.status(500).json({ error: 'Event could not be processed.' });
  }
}
