import type { NextApiRequest, NextApiResponse } from 'next';
import Stripe from 'stripe';
import { getBaseUrl } from '@/lib/baseUrl';
import { requireUser } from '@/lib/orgAccess';
import { planPriceIds } from '@/lib/plans';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end('Method Not Allowed'); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return res.status(503).json({ error: 'Card payments are not available yet.' });
  const priceId = req.body?.priceId;
  if (!planPriceIds().includes(priceId)) return res.status(400).json({ error: 'Unknown plan.' });

  const [{ data: customer }, { data: referral }] = await Promise.all([
    ctx.admin.from('customers').select('stripe_customer_id').eq('id', ctx.user.id).maybeSingle(),
    ctx.admin.from('referrals').select('id').eq('referred_user_id', ctx.user.id).limit(1).maybeSingle(),
  ]);

  try {
    const customerId = customer?.stripe_customer_id;
    const session = await new Stripe(secretKey).checkout.sessions.create({
      billing_address_collection: 'required',
      ...(customerId ? { customer: customerId } : { customer_email: ctx.user.email }),
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: `${getBaseUrl()}/profile`,
      cancel_url: `${getBaseUrl()}/subscriptions`,
      client_reference_id: ctx.user.id,
      metadata: { user_id: ctx.user.id, ...(referral ? { referral_id: String(referral.id) } : {}) },
      subscription_data: { metadata: { user_id: ctx.user.id } },
    });
    return res.status(200).json({ sessionId: session.id, url: session.url });
  } catch (error: any) {
    console.error('Stripe checkout failed:', error?.message);
    return res.status(502).json({ error: 'The payment page could not be opened. Please try again.' });
  }
}
