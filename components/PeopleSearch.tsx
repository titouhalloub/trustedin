import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { isHttpUrl } from '@/lib/url';
import { useVisitorT } from '@/components/platform/visitor';

type Found = { name: string; line: string; image: string | null; rows: { label: string; value?: string | number | null; href?: string | null }[] };

const join = (parts: (string | null | undefined)[], by = ', ') => parts.filter(Boolean).join(by);

function read(result: { type: string; data: any }): Found {
  const d = result.data;
  const linkedin = { label: 'LinkedIn', value: d.linkedin_url && 'Open page', href: d.linkedin_url };
  return result.type === 'person'
    ? { name: d.name, line: join([d.title, d.organization?.name], ' · '), image: d.photo_url, rows: [{ label: 'Company', value: d.organization?.name }, linkedin] }
    : { name: d.name, line: d.industry || '', image: d.logo_url, rows: [
        { label: 'Website', value: d.website_url?.replace(/^https?:\/\//, ''), href: d.website_url },
        { label: 'Employees', value: d.estimated_num_employees?.toLocaleString('en') },
        { label: 'Revenue', value: d.annual_revenue && Number(d.annual_revenue) ? `$${Number(d.annual_revenue).toLocaleString('en')}` : null },
        { label: 'Location', value: join([d.city, d.state, d.country]) }, linkedin,
      ] };
}

/** Looks up public business details of a person or company through Apollo. */
export function PeopleSearch() {
  const { t } = useVisitorT();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFound(null);
    setError(null);
    const response = await fetch('/api/peopleSearch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: query.trim() }) }).catch(() => null);
    const answer = await response?.json().catch(() => null);
    setBusy(false);
    if (response?.ok && answer?.data) setFound(read(answer));
    else setError(t(answer?.error || 'The look-up did not work. Please try again.'));
  };

  return (
    <>
      <PageHeader title={t('Look up a contact')} description={t('Enter a work email or a company website to see the business details that Apollo.io has. Up to 20 look-ups a day.')} />
      <form onSubmit={submit} className="flex max-w-xl gap-2">
        <Input aria-label={t('Work email or company website')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('name@company.com or company.com')} autoCapitalize="none" required />
        <Button type="submit" disabled={busy}>{busy ? t('Searching…') : t('Look up')}</Button>
      </form>
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{t(error)}</p>}
      {found && (
        <Card className="mt-6 max-w-xl">
          <CardContent className="pt-4 sm:pt-5">
            <div className="flex items-center gap-3"><UserAvatar name={found.name} src={found.image} className="h-11 w-11" /><div className="min-w-0"><h2 className="truncate text-base font-semibold">{found.name}</h2><p className="truncate text-sm text-muted-foreground">{found.line}</p></div></div>
            <dl className="mt-4 divide-y border-t text-sm">
              {found.rows.filter((row) => row.value).map((row) => (
                <div key={row.label} className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">{t(row.label)}</dt><dd className="min-w-0 truncate">{row.href && isHttpUrl(row.href) ? <a href={row.href} target="_blank" rel="noopener noreferrer nofollow" className="text-link hover:underline">{row.value === 'Open page' ? t('Open page') : row.value}</a> : row.value}</dd></div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}
    </>
  );
}
