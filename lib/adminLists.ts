import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE = 1000;

/** Reads every row of a query. Supabase returns 1,000 rows at most per request, so longer lists were cut off. */
export async function fetchAllRows<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, max = 50_000): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < max) {
    const { data, error } = await query(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    const page = (data as T[] | null) || [];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

export interface SubscriptionProfile {
  id: string;
  full_name: string;
  email: string;
  subscription: { plan_name: string; status: string; current_period_ends_at: string | null } | null;
}

/** Every member with their email address and plan. Needs a service-role client. */
export async function listSubscriptionProfiles(admin: SupabaseClient): Promise<SubscriptionProfile[]> {
  const emails = new Map<string, string>();
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw error;
    data.users.forEach((user) => emails.set(user.id, user.email || ''));
    if (data.users.length < PAGE) break;
  }
  const [profiles, products, prices, subscriptions] = await Promise.all([
    fetchAllRows<{ id: string; full_name: string | null }>((a, b) => admin.from('profiles').select('id, full_name').order('id').range(a, b)),
    fetchAllRows<{ id: string; name: string }>((a, b) => admin.from('products').select('id, name').order('id').range(a, b)),
    fetchAllRows<{ id: string; product_id: string }>((a, b) => admin.from('prices').select('id, product_id').order('id').range(a, b)),
    fetchAllRows<{ user_id: string; status: string; current_period_end: string | null; price_id: string }>((a, b) =>
      admin.from('subscriptions').select('user_id, status, current_period_end, price_id').order('user_id').range(a, b)),
  ]);
  const productNames = new Map(products.map((p) => [p.id, p.name]));
  const planNames = new Map(prices.map((p) => [p.id, productNames.get(p.product_id)]));
  const byUser = new Map(subscriptions.map((s) => [s.user_id, s]));
  return profiles.filter((p) => emails.has(p.id)).map((p) => {
    const subscription = byUser.get(p.id);
    return {
      id: p.id,
      full_name: p.full_name || '',
      email: emails.get(p.id) || '',
      subscription: subscription ? {
        plan_name: planNames.get(subscription.price_id) || 'Unknown Plan',
        status: subscription.status,
        current_period_ends_at: subscription.current_period_end,
      } : null,
    };
  });
}
