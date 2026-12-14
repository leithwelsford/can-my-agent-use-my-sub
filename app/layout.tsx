import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import Link from 'next/link';
import { focusRing, link, muted } from '@/components/ui';
import { loadSite } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { pageMetadata } from '@/lib/metadata';
import { ogImagePath } from '@/lib/routes';
import {
  DISCLAIMER,
  getAnalyticsConfig,
  getSiteConfig,
  isVercelAnalyticsEnabled,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from '@/lib/site';
import './globals.css';

export function generateMetadata(): Metadata {
  const { isSample } = loadSite();
  return {
    metadataBase: new URL(SITE_URL),
    ...pageMetadata({
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      path: '/',
      image: ogImagePath.site(),
      imageAlt: SITE_TITLE,
    }),
    title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
    // Never let a build that shows sample data be indexed.
    ...(isSample ? { robots: { index: false, follow: false } } : {}),
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
};

const NAV = [
  { href: '/', label: 'Matrix' },
  { href: '/changes/', label: 'Changes' },
  { href: '/report/', label: 'Report a change' },
  { href: '/sponsor/', label: 'Sponsor' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { isSample, today } = loadSite();
  const analytics = getAnalyticsConfig();
  const { github_repo: githubRepo } = getSiteConfig();

  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-white text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-zinc-900"
        >
          Skip to content
        </a>

        {isSample ? (
          <div role="note" data-testid="sample-banner" className="bg-yellow-300 px-4 py-2 text-center text-sm font-semibold text-yellow-950">
            Sample data. Every provider, plan, harness, rule and quote shown here is fictional placeholder content, not a real claim about
            any product.
          </div>
        ) : null}

        <header className="border-b border-zinc-200 dark:border-zinc-800">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
            <Link href="/" prefetch={false} className={`text-base font-bold tracking-tight ${focusRing}`}>
              {SITE_NAME}
            </Link>
            <nav aria-label="Main">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {NAV.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} prefetch={false} className={`inline-block py-1 underline-offset-4 hover:underline ${focusRing}`}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
          {children}
        </main>

        <footer className="border-t border-zinc-200 dark:border-zinc-800">
          <div className="mx-auto w-full max-w-7xl space-y-3 px-4 py-6 text-sm">
            <p data-testid="disclaimer" className="rounded-md bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
              <strong>Disclaimer:</strong> {DISCLAIMER}
            </p>
            <p className={`flex flex-wrap gap-x-4 gap-y-1 ${muted}`}>
              <Link className={link} href="/changes/" prefetch={false}>
                Changes
              </Link>
              <a className={link} href="/rss.xml">
                RSS
              </a>
              <Link className={link} href="/report/" prefetch={false}>
                Report a change
              </Link>
              <Link className={link} href="/sponsor/" prefetch={false}>
                Sponsor
              </Link>
              <a className={link} href={`https://github.com/${githubRepo}`} rel="noopener">
                Data on GitHub
              </a>
              <span>
                Site built <time dateTime={today}>{formatDate(today)}</time>
              </span>
            </p>
          </div>
        </footer>

        {analytics ? <script defer data-domain={analytics.domain} src={analytics.scriptUrl} /> : null}
        {isVercelAnalyticsEnabled() ? <Analytics /> : null}
      </body>
    </html>
  );
}
