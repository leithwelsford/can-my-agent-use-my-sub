import { loadSite } from './load';
import type { Harness, Plan, PricingModel, Provider, Rule } from './schema';

export * from './schema';
export { loadSite } from './load';

export const cellKey = (provider: string, plan: string, harness: string) => `${provider}/${plan}/${harness}`;

/** A plan and harness pair with no rule file is `unknown`, and specifically "not yet researched". */
export function unknownRule(provider: string, plan: string, harness: string): Rule {
  return { provider, plan, harness, status: 'unknown', sign_in_method: 'none', summary: '', sources: [], researched: false };
}

interface SiteIndex {
  providers: Map<string, Provider>;
  harnesses: Map<string, Harness>;
  models: Map<string, PricingModel>;
  rules: Map<string, Rule>;
}

let index: SiteIndex | undefined;

function getIndex(): SiteIndex {
  if (index) return index;
  const { data } = loadSite();
  index = {
    providers: new Map(data.providers.map((provider) => [provider.id, provider])),
    harnesses: new Map(data.harnesses.map((harness) => [harness.id, harness])),
    models: new Map(data.models.map((model) => [model.id, model])),
    rules: new Map(data.rules.map((rule) => [cellKey(rule.provider, rule.plan, rule.harness), rule])),
  };
  return index;
}

export const getProvider = (id: string): Provider | undefined => getIndex().providers.get(id);
export const getHarness = (id: string): Harness | undefined => getIndex().harnesses.get(id);
export const getModel = (id: string): PricingModel | undefined => getIndex().models.get(id);

export function getPlan(providerId: string, planId: string): { provider: Provider; plan: Plan } | undefined {
  const provider = getProvider(providerId);
  const plan = provider?.plans.find((candidate) => candidate.id === planId);
  return provider && plan ? { provider, plan } : undefined;
}

/** The rule for a cell, or an `unknown` placeholder when no rule file exists. */
export function getRule(provider: string, plan: string, harness: string): Rule {
  return getIndex().rules.get(cellKey(provider, plan, harness)) ?? unknownRule(provider, plan, harness);
}
