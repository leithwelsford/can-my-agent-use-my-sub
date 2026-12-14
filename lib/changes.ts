import type { Change } from './data/schema';

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Stable, unique anchor ids for changelog entries (used by /changes and the RSS feed). */
export function changeAnchors(changes: Change[]): string[] {
  const seen = new Map<string, number>();
  return changes.map((change) => {
    const base = `${change.date}-${slugify(change.title) || 'change'}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  });
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

interface FeedOptions {
  siteUrl: string;
  title: string;
  description: string;
  changes: Change[];
}

/** RSS 2.0 feed of rule changes, newest first. Pure: the same input gives the same XML. */
export function buildRssFeed({ siteUrl, title, description, changes }: FeedOptions): string {
  const anchors = changeAnchors(changes);
  const newest = changes[0]?.date;
  const items = changes.map((change, index) => {
    const url = `${siteUrl}/changes/#${anchors[index]}`;
    const body = `${change.summary} Source: ${change.source_url}`;
    return [
      '    <item>',
      `      <title>${escapeXml(change.title)}</title>`,
      `      <link>${escapeXml(url)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
      `      <pubDate>${new Date(`${change.date}T00:00:00Z`).toUTCString()}</pubDate>`,
      `      <description>${escapeXml(body)}</description>`,
      '    </item>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(`${siteUrl}/changes/`)}</link>`,
    `    <description>${escapeXml(description)}</description>`,
    '    <language>en</language>',
    `    <atom:link href="${escapeXml(`${siteUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    ...(newest ? [`    <lastBuildDate>${new Date(`${newest}T00:00:00Z`).toUTCString()}</lastBuildDate>`] : []),
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
