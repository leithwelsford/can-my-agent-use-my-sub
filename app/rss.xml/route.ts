import { buildRssFeed } from '@/lib/changes';
import { loadSite } from '@/lib/data';
import { SITE_NAME, SITE_URL } from '@/lib/site';

// Generated once, at build time, into out/rss.xml.
export const dynamic = 'force-static';

export function GET() {
  const { data } = loadSite();
  const xml = buildRssFeed({
    siteUrl: SITE_URL,
    title: `${SITE_NAME}: rule changes`,
    description: 'Changes to which AI subscriptions can be used in which agent harnesses, each with its source.',
    changes: data.changes,
  });
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
}
