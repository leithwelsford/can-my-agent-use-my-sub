/**
 * Top-level routes owned by the site itself. Provider ids and harness ids share
 * the top-level URL space (`/{provider}/{plan}` and `/{harness}`), so neither may
 * use one of these names. Add any new top-level route here.
 */
export const RESERVED_ROUTES = [
  'changes',
  'sponsor',
  'report',
  'og',
  // Reserved defensively: existing static files, framework paths and likely future pages.
  '404',
  'about',
  'api',
  'assets',
  'feed',
  'index',
  'robots',
  'rss',
  'sitemap',
  'sponsors',
  'static',
] as const;

export function isReservedRoute(id: string): boolean {
  return (RESERVED_ROUTES as readonly string[]).includes(id);
}

export const planPath = (provider: string, plan: string) => `/${provider}/${plan}/`;
export const providerPath = (provider: string) => `/${provider}/`;
export const harnessPath = (harness: string) => `/${harness}/`;
export const cellPath = (provider: string, plan: string, harness: string) => `/${provider}/${plan}/${harness}/`;
export const reportPath = (provider?: string, plan?: string, harness?: string) =>
  provider && plan && harness ? `/report/?cell=${provider}/${plan}/${harness}` : '/report/';

export const ogImagePath = {
  site: () => '/og/site.png',
  provider: (provider: string) => `/og/provider/${provider}.png`,
  plan: (provider: string, plan: string) => `/og/plan/${provider}/${plan}.png`,
  harness: (harness: string) => `/og/harness/${harness}.png`,
  cell: (provider: string, plan: string, harness: string) => `/og/cell/${provider}/${plan}/${harness}.png`,
};
