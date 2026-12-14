import { describe, expect, it } from 'vitest';
import { buildRssFeed, changeAnchors } from '@/lib/changes';
import type { Change } from '@/lib/data/schema';
import { formatDate, formatDateCompact, isPast, isStale } from '@/lib/dates';
import { buildIssueUrl, buildMailtoUrl } from '@/lib/report';
import { getAnalyticsConfig, isVercelAnalyticsEnabled } from '@/lib/site';
import { getSponsorConfig, getSponsorSlots, hasBookedSponsors } from '@/lib/sponsors';

const change = (overrides: Partial<Change> = {}): Change => ({
  date: '2026-12-09',
  title: 'Globex <starts> a pilot & more',
  summary: 'Sample "summary".',
  provider: 'globex',
  plans: [],
  harnesses: [],
  source_url: 'https://example.com/globex/pilot?a=1&b=2',
  ...overrides,
});

describe('dates', () => {
  it('formats ISO dates without depending on the locale', () => {
    expect(formatDate('2026-12-09')).toBe('9 Dec 2026');
    expect(formatDate('2027-01-31')).toBe('31 Jan 2027');
  });

  it('drops the year in matrix cells only while it matches the current year', () => {
    expect(formatDateCompact('2026-12-09', '2026-12-12')).toBe('9 Dec');
    expect(formatDateCompact('2026-12-09', '2027-01-02')).toBe('9 Dec 2026');
    expect(formatDateCompact('2027-01-09', '2026-12-12')).toBe('9 Jan 2027');
    expect(formatDateCompact('not-a-date', '2026-12-12')).toBe('not-a-date');
  });

  it('flags a rule as stale only after 30 days', () => {
    expect(isStale('2026-11-12', '2026-12-12')).toBe(false);
    expect(isStale('2026-11-11', '2026-12-12')).toBe(true);
    expect(isStale(undefined, '2026-12-12')).toBe(false);
  });

  it('knows when a pilot end date has passed', () => {
    expect(isPast('2027-01-09', '2027-01-09')).toBe(false);
    expect(isPast('2027-01-09', '2027-01-10')).toBe(true);
  });
});

describe('RSS feed', () => {
  it('lists every change with an escaped title, a permalink and a date', () => {
    const xml = buildRssFeed({
      siteUrl: 'https://site.example',
      title: 'Feed',
      description: 'Changes',
      changes: [change(), change({ date: '2026-11-01', title: 'Older' })],
    });
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml).toContain('<title>Globex &lt;starts&gt; a pilot &amp; more</title>');
    expect(xml).toContain('<link>https://site.example/changes/#2026-12-09-globex-starts-a-pilot-more</link>');
    expect(xml).toContain('<pubDate>Wed, 09 Dec 2026 00:00:00 GMT</pubDate>');
    expect(xml).toContain('https://example.com/globex/pilot?a=1&amp;b=2');
    expect(xml).toContain('<atom:link href="https://site.example/rss.xml" rel="self" type="application/rss+xml" />');
  });

  it('is still valid with no changes', () => {
    const xml = buildRssFeed({ siteUrl: 'https://site.example', title: 'Feed', description: 'Changes', changes: [] });
    expect(xml).toContain('<channel>');
    expect(xml).not.toContain('<item>');
  });

  it('gives duplicate titles on the same day distinct anchors', () => {
    expect(changeAnchors([change({ title: 'Same' }), change({ title: 'Same' })])).toEqual(['2026-12-09-same', '2026-12-09-same-2']);
  });
});

describe('report a change links', () => {
  const input = { cell: 'Acme Max (Acme AI) in MockPilot', link: 'https://example.com/terms?x=1&y=2', note: 'Line one\nLine two' };

  it('builds a prefilled GitHub issue URL on the repo', () => {
    const url = new URL(buildIssueUrl('owner/repo', input));
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/owner/repo/issues/new');
    expect(url.searchParams.get('title')).toBe('Rule change: Acme Max (Acme AI) in MockPilot');
    expect(url.searchParams.get('body')).toContain('https://example.com/terms?x=1&y=2');
    expect(url.searchParams.get('body')).toContain('Line one\nLine two');
  });

  it('builds a mailto fallback with the same content', () => {
    const url = buildMailtoUrl('someone@example.com', input);
    expect(url.startsWith('mailto:someone@example.com?subject=Rule%20change')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Line one\nLine two');
  });
});

describe('analytics', () => {
  it('is off unless a Plausible domain is set', () => {
    expect(getAnalyticsConfig({})).toBeUndefined();
    expect(getAnalyticsConfig({ NEXT_PUBLIC_PLAUSIBLE_DOMAIN: '  ' })).toBeUndefined();
  });

  it('uses the Plausible script by default and allows an override', () => {
    expect(getAnalyticsConfig({ NEXT_PUBLIC_PLAUSIBLE_DOMAIN: 'site.example' })).toEqual({
      domain: 'site.example',
      scriptUrl: 'https://plausible.io/js/script.js',
    });
    expect(
      getAnalyticsConfig({ NEXT_PUBLIC_PLAUSIBLE_DOMAIN: 'site.example', NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL: 'https://stats.example/js/s.js' })
        ?.scriptUrl,
    ).toBe('https://stats.example/js/s.js');
  });
});

describe('Vercel analytics', () => {
  it('is off unless switched on explicitly', () => {
    expect(isVercelAnalyticsEnabled({})).toBe(false);
    expect(isVercelAnalyticsEnabled({ NEXT_PUBLIC_VERCEL_ANALYTICS: '' })).toBe(false);
    expect(isVercelAnalyticsEnabled({ NEXT_PUBLIC_VERCEL_ANALYTICS: '0' })).toBe(false);
    expect(isVercelAnalyticsEnabled({ NEXT_PUBLIC_VERCEL_ANALYTICS: '1' })).toBe(true);
    expect(isVercelAnalyticsEnabled({ NEXT_PUBLIC_VERCEL_ANALYTICS: ' True ' })).toBe(true);
  });
});

describe('sponsor config', () => {
  it('always yields a full grid of 8 slots', () => {
    const config = getSponsorConfig();
    expect(config.slots).toBe(8);
    expect(getSponsorSlots(config)).toHaveLength(8);
  });

  it('puts sponsors first and leaves the rest empty', () => {
    const sponsor = { name: 'Tool', tagline: 'A tool', url: 'https://example.com' };
    const slots = getSponsorSlots({ price_label: 'x', slots: 8, sponsors: [sponsor] });
    expect(slots[0]).toEqual(sponsor);
    expect(slots.slice(1).every((slot) => slot === undefined)).toBe(true);
  });

  it('counts sponsors as booked only once one is listed', () => {
    const sponsor = { name: 'Tool', tagline: 'A tool', url: 'https://example.com' };
    expect(hasBookedSponsors({ price_label: 'x', slots: 8, sponsors: [] })).toBe(false);
    expect(hasBookedSponsors({ price_label: 'x', slots: 8, sponsors: [sponsor] })).toBe(true);
  });
});
