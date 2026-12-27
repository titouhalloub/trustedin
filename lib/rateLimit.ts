import type { NextApiResponse } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingSchema } from '@/lib/apiHelpers';

// Used until the consume_rate_limit migration is applied, or while the database is unreachable.
// Each server instance counts on its own, so it only slows abuse down.
const local = new Map<string, { count: number; resetAt: number }>();

export function consumeLocal(key: string, max: number, windowSeconds: number, now = Date.now()): boolean {
  if (local.size > 5000) for (const [k, v] of local) if (v.resetAt <= now) local.delete(k);
  const entry = local.get(key);
  if (!entry || entry.resetAt <= now) {
    local.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

/**
 * Counts one use of an action. Sends a 429 answer and returns false once the limit is reached.
 * `admin` must be a service-role client: browsers cannot run the counter themselves.
 */
export async function enforceRateLimit(
  admin: SupabaseClient, res: NextApiResponse,
  { action, userId, max, windowSeconds }: { action: string; userId: string; max: number; windowSeconds: number },
): Promise<boolean> {
  const key = `${action}:${userId}`;
  const { data, error } = await admin.rpc('consume_rate_limit', { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  if (error && !isMissingSchema(error)) console.error('Rate limit check failed:', error.message);
  const allowed = error ? consumeLocal(key, max, windowSeconds) : data === true;
  if (!allowed) {
    res.setHeader('Retry-After', String(windowSeconds));
    res.status(429).json({ error: 'You have reached the limit for this action. Please try again later.' });
  }
  return allowed;
}
