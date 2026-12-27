// Same handler as /api/stripe/webhook, kept because Stripe may be set up with either address.
export { handleStripeWebhook as default } from '@/lib/stripeWebhook';

export const config = { api: { bodyParser: false } };
