import type { Metadata } from 'next';
import { OG_IMAGE_SIZE } from './og-size';
import { getSiteConfig, SITE_NAME } from './site';

interface PageMeta {
  title: string;
  description: string;
  /** Path of the page, with a trailing slash, e.g. `/acme/max/`. */
  path: string;
  /** Path of the build-time OG image under /og/. */
  image: string;
  imageAlt: string;
}

/**
 * Canonical URL plus complete Open Graph and Twitter card tags for one page.
 * Relative URLs are resolved against `metadataBase` (NEXT_PUBLIC_SITE_URL) in the root layout.
 */
export function pageMetadata({ title, description, path, image, imageAlt }: PageMeta): Metadata {
  const { x_handle: xHandle } = getSiteConfig();
  return {
    title,
    description,
    alternates: {
      canonical: path,
      types: { 'application/rss+xml': [{ url: '/rss.xml', title: `${SITE_NAME}: rule changes` }] },
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      images: [{ url: image, ...OG_IMAGE_SIZE, alt: imageAlt, type: 'image/png' }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [{ url: image, alt: imageAlt }],
      ...(xHandle ? { creator: `@${xHandle}` } : {}),
    },
  };
}
