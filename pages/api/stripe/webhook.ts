export { handleStripeWebhook as default } from '@/lib/stripeWebhook';

// The signature covers the exact bytes Stripe sent, so Next.js must not parse the body.
export const config = { api: { bodyParser: false } };
