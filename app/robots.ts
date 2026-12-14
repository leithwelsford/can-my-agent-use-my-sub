import type { MetadataRoute } from 'next';
import { loadSite } from '@/lib/data';
import { absoluteUrl } from '@/lib/site';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  // A build that shows sample data must not be indexed.
  if (loadSite().isSample) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/' }, sitemap: absoluteUrl('/sitemap.xml') };
}
