/** The Stripe prices that can be bought. Anything else sent to checkout is refused. */
export const planPriceIds = () => [
  process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID,
  process.env.NEXT_PUBLIC_STRIPE_BUSINESS_PRICE_ID,
  process.env.NEXT_PUBLIC_STRIPE_RECRUITER_STARTER_PRICE_ID,
  process.env.NEXT_PUBLIC_STRIPE_RECRUITER_PRO_PRICE_ID,
  process.env.NEXT_PUBLIC_STRIPE_RECRUITER_ENTERPRISE_PRICE_ID,
].filter((id): id is string => !!id);

export const PAID_PLAN_NAMES = ['Pro / Growth', 'Business', 'Recruiter Starter', 'Recruiter Pro', 'Recruiter Enterprise'];
