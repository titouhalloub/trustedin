import type { NextApiResponse } from 'next';

/**
 * True when a database call failed because a migration has not been applied yet
 * (unknown function, table or column), so callers can degrade instead of failing.
 */
export function isMissingSchema(error: { code?: string } | null | undefined): boolean {
  return !!error?.code && ['PGRST202', 'PGRST204', 'PGRST205', '42883', '42P01', '42703'].includes(error.code);
}

/** Adds a cookie without dropping the ones already on the response, such as a refreshed session. */
export function appendCookie(res: Pick<NextApiResponse, 'getHeader' | 'setHeader'>, cookie: string) {
  const existing = res.getHeader('Set-Cookie');
  const cookies = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
  res.setHeader('Set-Cookie', [...cookies, cookie]);
}

/** Escapes text placed inside a Postgres LIKE/ILIKE pattern, so "%" and "_" match themselves. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** Quotes a value used inside a PostgREST .or() filter, so commas and brackets cannot add conditions. */
export const quoteFilterValue = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`;

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
