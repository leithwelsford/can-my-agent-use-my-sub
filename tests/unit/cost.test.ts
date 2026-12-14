import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOURS_PER_DAY,
  DEFAULT_USAGE_ASSUMPTIONS,
  estimateCostComparison,
  formatUsd,
  usageLevelLabel,
  type ModelPrice,
} from '@/lib/cost';

const large: ModelPrice = { id: 'large', name: 'Large', input_usd_per_mtok: 5, output_usd_per_mtok: 25 };
const small: ModelPrice = { id: 'small', name: 'Small', input_usd_per_mtok: 1, output_usd_per_mtok: 5 };

describe('estimateCostComparison', () => {
  it('defaults to a regular user, with 24/7 at the far end', () => {
    expect(DEFAULT_HOURS_PER_DAY).toBe(4);
    expect(usageLevelLabel(DEFAULT_HOURS_PER_DAY)).toBe('Regular user');
    expect(usageLevelLabel(24)).toBe('Heavy 24/7 user');
  });

  it('turns hours per day into monthly tokens using the stated assumptions', () => {
    const result = estimateCostComparison({ planPriceUsdMonth: 200, models: [], hoursPerDay: 24 });
    // 24 h x 30 days = 720 agent-hours; 1M input and 40k output tokens per hour.
    expect(result.inputMtokPerMonth).toBe(720);
    expect(result.outputMtokPerMonth).toBeCloseTo(28.8, 10);
    expect(result.models).toEqual([]);
  });

  it('prices input and output tokens per model and compares with the plan price', () => {
    const result = estimateCostComparison({ planPriceUsdMonth: 200, models: [large, small], hoursPerDay: 24 });
    expect(result.models.map((model) => model.id)).toEqual(['large', 'small']);

    const [first, second] = result.models;
    expect(first).toMatchObject({ inputCostUsd: 3600, outputCostUsd: 720, apiCostUsd: 4320, differenceUsd: 4120 });
    expect(first!.multipleOfPlanPrice).toBeCloseTo(21.6, 10);
    expect(second).toMatchObject({ inputCostUsd: 720, outputCostUsd: 144, apiCostUsd: 864, differenceUsd: 664 });
    expect(second!.multipleOfPlanPrice).toBeCloseTo(4.32, 10);
  });

  it('scales linearly with usage', () => {
    const full = estimateCostComparison({ planPriceUsdMonth: 200, models: [large], hoursPerDay: 24 });
    const half = estimateCostComparison({ planPriceUsdMonth: 200, models: [large], hoursPerDay: 12 });
    expect(half.models[0]!.apiCostUsd).toBe(full.models[0]!.apiCostUsd / 2);
    expect(half.inputMtokPerMonth).toBe(full.inputMtokPerMonth / 2);
  });

  it('reports a negative difference when the API is cheaper than the plan', () => {
    const result = estimateCostComparison({ planPriceUsdMonth: 200, models: [small], hoursPerDay: 1 });
    // 30 h: 30M input x $1 + 1.2M output x $5 = $36.
    expect(result.models[0]!.apiCostUsd).toBe(36);
    expect(result.models[0]!.differenceUsd).toBe(-164);
    expect(result.models[0]!.multipleOfPlanPrice).toBeCloseTo(0.18, 10);
  });

  it('clamps usage to 0-24 hours a day and treats bad input as zero', () => {
    const cost = (hoursPerDay: number) =>
      estimateCostComparison({ planPriceUsdMonth: 20, models: [large], hoursPerDay }).models[0]!.apiCostUsd;
    expect(cost(0)).toBe(0);
    expect(cost(-5)).toBe(0);
    expect(cost(Number.NaN)).toBe(0);
    expect(cost(100)).toBe(cost(24));
    expect(estimateCostComparison({ planPriceUsdMonth: 20, models: [], hoursPerDay: 100 }).hoursPerDay).toBe(24);
  });

  it('has no multiple for a free plan', () => {
    const result = estimateCostComparison({ planPriceUsdMonth: 0, models: [large], hoursPerDay: 24 });
    expect(result.models[0]!.multipleOfPlanPrice).toBeNull();
    expect(result.models[0]!.differenceUsd).toBe(4320);
  });

  it('accepts custom assumptions', () => {
    const result = estimateCostComparison({
      planPriceUsdMonth: 100,
      models: [large],
      hoursPerDay: 2,
      assumptions: { inputTokensPerHour: 500_000, outputTokensPerHour: 100_000, daysPerMonth: 20 },
    });
    // 40 h: 20M input x $5 + 4M output x $25 = $200.
    expect(result.inputMtokPerMonth).toBe(20);
    expect(result.outputMtokPerMonth).toBe(4);
    expect(result.models[0]!.apiCostUsd).toBe(200);
    expect(result.models[0]!.multipleOfPlanPrice).toBe(2);
  });

  it('rounds money to cents', () => {
    const odd: ModelPrice = { id: 'odd', name: 'Odd', input_usd_per_mtok: 0.333, output_usd_per_mtok: 1.111 };
    const result = estimateCostComparison({ planPriceUsdMonth: 9.99, models: [odd], hoursPerDay: 7 });
    for (const value of [result.models[0]!.inputCostUsd, result.models[0]!.outputCostUsd, result.models[0]!.apiCostUsd]) {
      expect(Math.round(value * 100) / 100).toBe(value);
    }
  });

  it('does not mutate the default assumptions', () => {
    const before = { ...DEFAULT_USAGE_ASSUMPTIONS };
    estimateCostComparison({ planPriceUsdMonth: 200, models: [large], hoursPerDay: 24 });
    expect(DEFAULT_USAGE_ASSUMPTIONS).toEqual(before);
  });
});

describe('formatUsd', () => {
  it('shows cents only for small non-integer amounts', () => {
    expect(formatUsd(20)).toBe('$20');
    expect(formatUsd(9.99)).toBe('$9.99');
    expect(formatUsd(4320)).toBe('$4,320');
    expect(formatUsd(249.5)).toBe('$250');
  });
});
