import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

/** Placeholder used until NEXT_PUBLIC_SITE_URL is set on the host. */
export const PLACEHOLDER_SITE_URL = 'https://canmyagentusemysub.example';

/** Public base URL of the site, without a trailing slash. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || PLACEHOLDER_SITE_URL).replace(/\/+$/, '');

export const SITE_NAME = 'Can my agent use my sub?';
export const SITE_TITLE = 'Can my agent use my AI subscription?';
export const SITE_DESCRIPTION =
  'A sourced matrix of which AI subscriptions you can use inside which agent harnesses, how to sign in, the ban risk, and what the same usage would cost through the API.';

export const DISCLAIMER =
  "Not legal advice. Providers change their rules often, so always check the provider's own terms before relying on anything here. This site is independent and is not affiliated with, endorsed by or sponsored by any AI provider or harness listed.";

export const absoluteUrl = (pathname: string) => `${SITE_URL}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;

const siteConfigSchema = z.object({
  // Optional: leave empty to show no email address anywhere on the site.
  contact_email: z.preprocess((value) => (value === null || value === '' ? undefined : value), z.string().email().optional()),
  github_repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'must look like owner/repo'),
  x_handle: z.preprocess((value) => (value === null || value === '' ? undefined : value), z.string().optional()),
});

export type SiteConfig = z.output<typeof siteConfigSchema>;

let cachedConfig: SiteConfig | undefined;

export function getSiteConfig(): SiteConfig {
  if (!cachedConfig) {
    const file = path.join(process.cwd(), 'content', 'site.yaml');
    cachedConfig = siteConfigSchema.parse(parseYaml(fs.readFileSync(file, 'utf8')));
  }
  return cachedConfig;
}

/**
 * Vercel Web Analytics stays off unless NEXT_PUBLIC_VERCEL_ANALYTICS is "1" or "true" at build time.
 * It only counts anything on a Vercel project that has Web Analytics switched on, so builds
 * elsewhere (local, forks, other hosts) leave it unset and load no script.
 */
export function isVercelAnalyticsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.NEXT_PUBLIC_VERCEL_ANALYTICS?.trim().toLowerCase();
  return value === '1' || value === 'true';
}

/** Plausible stays off unless NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set at build time. */
export function getAnalyticsConfig(env: Record<string, string | undefined> = process.env) {
  const domain = env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN?.trim();
  if (!domain) return undefined;
  return {
    domain,
    scriptUrl: env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL?.trim() || 'https://plausible.io/js/script.js',
  };
}
