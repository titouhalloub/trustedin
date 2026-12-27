/**
 * The public address of the site, without a trailing slash. Three variable names are in use across
 * deployments; NEXT_PUBLIC_APP_URL is the preferred one. In the browser the current address is the last resort.
 */
export function getBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  return configured.replace(/\/+$/, '');
}
