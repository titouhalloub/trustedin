import { describe, expect, it } from '@jest/globals';
import { mergeMessages } from '../../components/messaging/mergeMessages';
import { subscriptionGivesAccess } from '../entitlements';
import { audienceFilter, containsAny } from '../feed';
import { applyAction, salaryText } from '../jobs';
import { consumeLocal } from '../rateLimit';
import { isPublicRoute, safeRedirectPath } from '../routes';
import { isHttpUrl } from '../url';
import { readPagePreview } from '@/lib/pagePreview';
import { countingStatuses, nextVerificationLevel } from '../verificationReview';

describe('link previews', () => {
  const page = 'https://example.com/a/b';
  it('reads the published tags in any order and quoting', () => {
    expect(readPagePreview(`<title>Plain</title><META content='A &amp; B > C' property="og:title"><meta name=description content="It&#39;s good"><meta property="og:image" content="/x.png">`, page))
      .toEqual({ title: 'A & B > C', description: "It's good", image: 'https://example.com/x.png' });
  });
  it('falls back to the title and the icon', () => {
    expect(readPagePreview('<title>\n Plain </title><link rel="shortcut icon" href="i.ico">', page)).toEqual({ title: 'Plain', description: '', image: 'https://example.com/a/i.ico' });
  });
  it('needs a title and refuses other kinds of address', () => {
    expect(readPagePreview('<p>nothing</p>', page)).toBeNull();
    expect(readPagePreview('<title>x</title><meta property="og:image" content="javascript:alert(1)">', page)?.image).toBe('');
  });
  it('stays fast on a hostile page', () => {
    const start = Date.now();
    readPagePreview('<meta "'.repeat(150_000) + '<title'.repeat(50_000), page);
    expect(Date.now() - start).toBeLessThan(1500);
  });
});

describe('identity level', () => {
  const level = (current: string | null, previousStatus: string, newStatus: any, others: string[] = []) => nextVerificationLevel({ current, previousStatus, newStatus, others });
  it('is verified after an approval', () => expect(level('unverified', 'pending', 'approved')).toBe('verified'));
  it('stays verified when a different, never approved submission is rejected', () => expect(level('verified', 'pending', 'rejected')).toBe('verified'));
  it('is lost when the approval itself is withdrawn', () => expect(level('verified', 'approved', 'declined')).toBe('unverified'));
  it('is kept while another approval exists', () => expect(level('verified', 'approved', 'declined', ['approved'])).toBe('verified'));
  it('ignores a Didit check that was opened and left', () => {
    expect(countingStatuses([{ status: 'pending', verification_type: 'didit' }, { status: 'pending', verification_type: 'didit', provider_event_id: 'e1' }, { status: 'pending', verification_type: 'identity' }])).toEqual(['pending', 'pending']);
    expect(level('pending', 'pending', 'rejected', countingStatuses([{ status: 'pending', verification_type: 'didit' }]))).toBe('unverified');
  });
  it('is pending while another check is open', () => expect(level('unverified', 'pending', 'rejected', ['pending'])).toBe('pending'));
});

describe('subscription access', () => {
  const now = Date.parse('2027-01-10');
  it('accepts an active plan and a running trial', () => {
    expect(subscriptionGivesAccess({ status: 'active' }, now)).toBe(true);
    expect(subscriptionGivesAccess({ status: 'trialing', current_period_ends_at: '2027-01-11' }, now)).toBe(true);
  });
  it('refuses an ended trial, a cancelled plan and no plan', () => {
    expect(subscriptionGivesAccess({ status: 'trialing', current_period_ends_at: '2027-01-09' }, now)).toBe(false);
    expect(subscriptionGivesAccess({ status: 'canceled' }, now)).toBe(false);
    expect(subscriptionGivesAccess({ status: 'trialing' }, now)).toBe(false);
    expect(subscriptionGivesAccess(null, now)).toBe(false);
  });
});

describe('links typed by members', () => {
  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.test', ''])('refuses %s', (url) => {
    expect(isHttpUrl(url)).toBe(false);
    expect(applyAction({ title: 'Job', application_method: 'url', application_contact: url }).kind).toBe('none');
  });
  it('does not let an address add mail headers', () => {
    expect(applyAction({ title: 'Job', application_method: 'email', application_contact: 'a@b.test?bcc=c@d.test' }).kind).toBe('none');
    expect(applyAction({ title: 'A & B', application_method: 'email', application_contact: 'a@b.test' })).toEqual({ kind: 'email', href: 'mailto:a@b.test?subject=Application%3A%20A%20%26%20B' });
  });
});

describe('return path after sign-in', () => {
  it('keeps a path on this site', () => expect(safeRedirectPath('/jobs?id=4#top')).toBe('/jobs?id=4#top'));
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/a\nb', '/auth?redirect=/auth', null, 5])('falls back for %p', (value) => expect(safeRedirectPath(value)).toBe('/feed'));
  it('opens only the exact public pages', () => {
    expect(isPublicRoute('/papo/[username]/[slug]')).toBe(true);
    expect(isPublicRoute('/papo/dashboard')).toBe(false);
  });
});

describe('search text and post audience', () => {
  it('escapes wildcards, quotes and commas', () => {
    expect(containsAny(['name'], 'a,b')).toBe('name.ilike."%a,b%"');
    expect(containsAny(['name'], '50%')).toBe('name.ilike."%50\\\\%%"');
    expect(containsAny(['name'], 'x"),id.gt.0')).toBe('name.ilike."%x\\"),id.gt.0%"');
  });
  it('shows "connections" posts only from connected members', () => {
    expect(audienceFilter('me', [])).toBe('author_id.eq.me,audience.is.null,audience.eq.anyone');
    expect(audienceFilter('me', ['a', 'b'])).toContain('and(audience.eq.connections,author_id.in.(a,b))');
  });
});

it('counts uses within a time window', () => {
  const use = (at: number) => consumeLocal('test', 2, 60, at);
  expect([use(0), use(1), use(2), use(60_001)]).toEqual([true, true, false, true]);
});

it('adds new messages once and keeps them in order', () => {
  const at = (id: number) => ({ id, created_at: `2027-01-01T00:00:0${id}Z` });
  expect(mergeMessages([at(2)], [at(3), at(1), at(2)]).map((m) => m.id)).toEqual([1, 2, 3]);
});

it('writes a salary in words', () => {
  expect(salaryText({ salary_min: 50000, salary_max: 70000, salary_currency: 'usd', salary_type: 'yearly' })).toBe('50,000 to 70,000 USD yearly');
  expect(salaryText({ salary_max: 900 })).toBe('Up to 900');
  expect(salaryText({})).toBeNull();
});
