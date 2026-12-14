'use client';

import { useState } from 'react';
import {
  DEFAULT_HOURS_PER_DAY,
  DEFAULT_USAGE_ASSUMPTIONS,
  estimateCostComparison,
  formatUsd,
  MAX_HOURS_PER_DAY,
  MIN_HOURS_PER_DAY,
  usageLevelLabel,
} from '@/lib/cost';
import { formatDate } from '@/lib/dates';
import { link, muted } from './ui';

export interface CostModel {
  id: string;
  name: string;
  input_usd_per_mtok: number;
  output_usd_per_mtok: number;
  source_url: string;
  retrieved: string;
}

const formatTokens = (mtok: number) =>
  mtok >= 1000 ? `${(mtok / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}B` : `${mtok.toLocaleString('en-US', { maximumFractionDigits: 1 })}M`;

export function CostComparison({ planName, planPriceUsdMonth, models }: { planName: string; planPriceUsdMonth: number; models: CostModel[] }) {
  const [hoursPerDay, setHoursPerDay] = useState(DEFAULT_HOURS_PER_DAY);
  const comparison = estimateCostComparison({ planPriceUsdMonth, models, hoursPerDay });
  const assumptions = DEFAULT_USAGE_ASSUMPTIONS;

  if (models.length === 0) {
    return (
      <p className={muted}>
        No API-equivalent models are listed for {planName} yet, so there is nothing to compare its {formatUsd(planPriceUsdMonth)}/month price
        against.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="usage-slider" className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">
          <span>How much do you use it?</span>
          <output htmlFor="usage-slider" className="font-normal">
            <strong>{usageLevelLabel(hoursPerDay)}</strong>: an agent working {hoursPerDay} {hoursPerDay === 1 ? 'hour' : 'hours'} a day
          </output>
        </label>
        <input
          id="usage-slider"
          type="range"
          className="mt-2 w-full accent-zinc-900 dark:accent-zinc-100"
          min={MIN_HOURS_PER_DAY}
          max={MAX_HOURS_PER_DAY}
          step={1}
          value={hoursPerDay}
          onChange={(event) => setHoursPerDay(Number(event.target.value))}
        />
        <div className={`flex justify-between text-xs ${muted}`} aria-hidden="true">
          <span>Light (1 h/day)</span>
          <span>Heavy 24/7</span>
        </div>
        <p className={`mt-2 text-sm ${muted}`} data-testid="cost-caveat">
          This estimates what the API would charge for that much work. A subscription has usage limits, so the plan may not actually give
          you this much usage.
        </p>
      </div>

      <ul className="divide-y divide-zinc-200 border-y border-zinc-300 dark:divide-zinc-800 dark:border-zinc-700">
        <li className="flex items-start justify-between gap-4 py-3">
          <div>
            <p className="font-semibold">{planName} subscription</p>
            <p className={`text-xs ${muted}`}>Flat price, within the plan&apos;s usage limits</p>
          </div>
          <p className="shrink-0 text-right text-lg font-bold tabular-nums">
            {formatUsd(planPriceUsdMonth)}
            <span className={`block text-xs font-normal ${muted}`}>per month</span>
          </p>
        </li>
        {comparison.models.map((model, index) => (
          <li key={model.id} className="flex items-start justify-between gap-4 py-3">
            <div>
              <p className="font-semibold">API: {model.name}</p>
              <p className={`text-xs ${muted}`}>
                ${models[index]!.input_usd_per_mtok} in / ${models[index]!.output_usd_per_mtok} out per 1M tokens (
                <a className={link} href={models[index]!.source_url} target="_blank" rel="noopener noreferrer">
                  price source
                </a>
                , {formatDate(models[index]!.retrieved)})
              </p>
            </div>
            <p className="shrink-0 text-right text-lg font-bold tabular-nums" data-testid="api-cost">
              ≈ {formatUsd(Math.round(model.apiCostUsd))}
              <span className={`block text-xs font-normal ${muted}`}>
                {model.multipleOfPlanPrice === null
                  ? 'per month'
                  : model.multipleOfPlanPrice >= 1
                    ? `per month, about ${model.multipleOfPlanPrice >= 10 ? Math.round(model.multipleOfPlanPrice) : model.multipleOfPlanPrice.toFixed(1)}× the plan`
                    : `per month, ${formatUsd(Math.round(-model.differenceUsd))} less than the plan`}
              </span>
            </p>
          </li>
        ))}
      </ul>

      <p className="rounded-md bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">
        <strong>Assumption, not a measurement:</strong> one agent working for an hour reads about{' '}
        {(assumptions.inputTokensPerHour / 1_000_000).toLocaleString('en-US')}M input tokens and writes about{' '}
        {(assumptions.outputTokensPerHour / 1000).toLocaleString('en-US')}k output tokens, over a {assumptions.daysPerMonth}-day month. At this
        setting that is {formatTokens(comparison.inputMtokPerMonth)} input and {formatTokens(comparison.outputMtokPerMonth)} output tokens a
        month, billed at list price with no prompt-caching or batch discount, so a real API bill may be lower.
      </p>
    </div>
  );
}
