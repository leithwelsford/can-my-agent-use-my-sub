import type { Rule, SiteData } from './data/schema';

/** The parts of a rule needed to render a cell and its detail drawer. */
export type MatrixCell = Omit<Rule, 'provider' | 'plan' | 'harness'>;

/** Everything the client-side matrix needs, serialised into the home page. */
export interface MatrixData {
  /** Build date (ISO), used for stale badges until the browser's own date takes over. */
  today: string;
  providers: { id: string; name: string; plans: { id: string; name: string; price_usd_month: number }[] }[];
  harnesses: { id: string; name: string; open_source: boolean }[];
  /** Keyed by `provider/plan/harness`. A missing key means `unknown`. */
  cells: Record<string, MatrixCell>;
}

/** A cell with no rule file: not yet researched. */
export const UNKNOWN_CELL: MatrixCell = { status: 'unknown', sign_in_method: 'none', summary: '', sources: [], researched: false };

export const matrixKey = (provider: string, plan: string, harness: string) => `${provider}/${plan}/${harness}`;

export function toMatrixCell(rule: Rule): MatrixCell {
  return {
    status: rule.status,
    sign_in_method: rule.sign_in_method,
    summary: rule.summary,
    how_to: rule.how_to,
    pilot_ends: rule.pilot_ends,
    ban_risk_notes: rule.ban_risk_notes,
    sources: rule.sources,
    last_verified: rule.last_verified,
    researched: rule.researched,
  };
}

export function buildMatrixData(data: SiteData, today: string): MatrixData {
  return {
    today,
    providers: data.providers
      .filter((provider) => provider.plans.length > 0)
      .map((provider) => ({
        id: provider.id,
        name: provider.name,
        plans: provider.plans.map((plan) => ({ id: plan.id, name: plan.name, price_usd_month: plan.price_usd_month })),
      })),
    harnesses: data.harnesses.map((harness) => ({ id: harness.id, name: harness.name, open_source: harness.open_source })),
    cells: Object.fromEntries(
      data.rules.map((rule) => [matrixKey(rule.provider, rule.plan, rule.harness), toMatrixCell(rule)]),
    ),
  };
}
