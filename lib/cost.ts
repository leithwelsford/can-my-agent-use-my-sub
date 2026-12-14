/**
 * Cost comparison: a plan's flat monthly price versus an estimate of what the
 * same usage would cost through the API.
 *
 * All of the maths lives in `estimateCostComparison`, a pure function.
 */

export interface UsageAssumptions {
  /** Input (prompt) tokens an agent consumes per hour of continuous work. */
  inputTokensPerHour: number;
  /** Output (completion) tokens an agent produces per hour of continuous work. */
  outputTokensPerHour: number;
  /** Days in the billing month. */
  daysPerMonth: number;
}

/**
 * ASSUMPTION, not a measurement: one agent working continuously for an hour reads
 * about 1M input tokens and writes about 40k output tokens. Billed at list price
 * with no prompt-caching or batch discount.
 */
export const DEFAULT_USAGE_ASSUMPTIONS: UsageAssumptions = {
  inputTokensPerHour: 1_000_000,
  outputTokensPerHour: 40_000,
  daysPerMonth: 30,
};

export const MIN_HOURS_PER_DAY = 1;
export const MAX_HOURS_PER_DAY = 24;
/**
 * The slider starts at a regular working pattern. Round-the-clock use is still
 * there at the far end, but it is not what most people's bill would look like.
 */
export const DEFAULT_HOURS_PER_DAY = 4;

export interface ModelPrice {
  id: string;
  name: string;
  input_usd_per_mtok: number;
  output_usd_per_mtok: number;
}

export interface ModelCostEstimate {
  id: string;
  name: string;
  inputCostUsd: number;
  outputCostUsd: number;
  /** Estimated API cost for the month, in USD. */
  apiCostUsd: number;
  /** apiCostUsd divided by the plan price; null when the plan is free. */
  multipleOfPlanPrice: number | null;
  /** apiCostUsd minus the plan price (negative when the API is cheaper). */
  differenceUsd: number;
}

export interface CostComparison {
  hoursPerDay: number;
  /** Tokens per month implied by the usage level, in millions. */
  inputMtokPerMonth: number;
  outputMtokPerMonth: number;
  planPriceUsdMonth: number;
  models: ModelCostEstimate[];
}

export interface CostComparisonInput {
  planPriceUsdMonth: number;
  models: ModelPrice[];
  /** Hours per day an agent is working; clamped to 0-24. */
  hoursPerDay: number;
  assumptions?: UsageAssumptions;
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

export function estimateCostComparison({
  planPriceUsdMonth,
  models,
  hoursPerDay,
  assumptions = DEFAULT_USAGE_ASSUMPTIONS,
}: CostComparisonInput): CostComparison {
  const hours = Number.isFinite(hoursPerDay) ? Math.min(24, Math.max(0, hoursPerDay)) : 0;
  const hoursPerMonth = hours * assumptions.daysPerMonth;
  const inputMtokPerMonth = (hoursPerMonth * assumptions.inputTokensPerHour) / 1_000_000;
  const outputMtokPerMonth = (hoursPerMonth * assumptions.outputTokensPerHour) / 1_000_000;

  return {
    hoursPerDay: hours,
    inputMtokPerMonth,
    outputMtokPerMonth,
    planPriceUsdMonth,
    models: models.map((model) => {
      const inputCostUsd = roundCents(inputMtokPerMonth * model.input_usd_per_mtok);
      const outputCostUsd = roundCents(outputMtokPerMonth * model.output_usd_per_mtok);
      const apiCostUsd = roundCents(inputCostUsd + outputCostUsd);
      return {
        id: model.id,
        name: model.name,
        inputCostUsd,
        outputCostUsd,
        apiCostUsd,
        multipleOfPlanPrice: planPriceUsdMonth > 0 ? apiCostUsd / planPriceUsdMonth : null,
        differenceUsd: roundCents(apiCostUsd - planPriceUsdMonth),
      };
    }),
  };
}

/** Plain-language label for a usage level on the slider. */
export function usageLevelLabel(hoursPerDay: number): string {
  if (hoursPerDay >= 24) return 'Heavy 24/7 user';
  if (hoursPerDay >= 12) return 'Very heavy user';
  if (hoursPerDay >= 6) return 'Heavy workday user';
  if (hoursPerDay >= 3) return 'Regular user';
  return 'Light user';
}

export function formatUsd(value: number): string {
  const hasCents = Math.abs(value) < 100 && !Number.isInteger(value);
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  })}`;
}
