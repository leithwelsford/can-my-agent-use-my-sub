import type { z } from 'zod';
import { isPast, isStale, STALE_AFTER_DAYS, toIsoDate } from '../dates';
import { isReservedRoute } from '../routes';
import {
  changeSchema,
  changesSchema,
  harnessSchema,
  ID_PATTERN,
  planSchema,
  pricingModelSchema,
  pricingSchema,
  providerSchema,
  ruleObjectSchema,
  ruleSchema,
  sourceSchema,
  type Change,
  type Harness,
  type PricingModel,
  type Provider,
  type Rule,
  type SiteData,
} from './schema';

export interface DataIssue {
  /** Path of the offending file, relative to the data directory. */
  file: string;
  message: string;
}

/** Parsed-but-unvalidated YAML, keyed by file name (e.g. `acme-ai.yaml`). */
export interface RawDataset {
  providers: Record<string, unknown>;
  harnesses: Record<string, unknown>;
  rules: Record<string, unknown>;
  /** Contents of pricing/api.yaml, or undefined when the file is missing. */
  pricing: unknown;
  /** Contents of changes.yaml, or undefined when the file is missing. */
  changes: unknown;
}

export interface ValidationResult {
  data: SiteData;
  /** Any error fails the build. */
  errors: DataIssue[];
  /** Warnings never fail the build (stale rules, unknown keys, ended pilots, ...). */
  warnings: DataIssue[];
}

const stripExtension = (fileName: string) => fileName.replace(/\.ya?ml$/i, '');

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keys that are not part of the contract are reported as warnings (typos, extra fields). */
function unknownKeys(value: unknown, shape: Record<string, unknown>, prefix = ''): string[] {
  if (!isRecord(value)) return [];
  return Object.keys(value)
    .filter((key) => !(key in shape))
    .map((key) => `${prefix}${key}`);
}

function unknownKeysInList(value: unknown, shape: Record<string, unknown>, prefix: string): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => unknownKeys(item, shape, `${prefix}[${index}].`));
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

/**
 * Validates a raw dataset against the data contract and returns normalised data.
 *
 * Build-failing errors:
 *  - a rule with a status other than `unknown` has no source (or is missing required fields);
 *  - a rule references a provider, plan or harness that does not exist;
 *  - a plan's `api_equivalent_models` id is missing from pricing/api.yaml;
 *  - a provider id collides with a harness id, or either collides with a reserved route;
 *  - any file does not match its schema or naming convention.
 *
 * A `last_verified` older than 30 days is only a warning; the UI shows a "stale" badge.
 */
export function validateDataset(raw: RawDataset, options: { today?: string } = {}): ValidationResult {
  const today = options.today ?? toIsoDate(new Date());
  const errors: DataIssue[] = [];
  const warnings: DataIssue[] = [];
  const error = (file: string, message: string) => errors.push({ file, message });
  const warn = (file: string, message: string) => warnings.push({ file, message });
  const warnUnknownKeys = (file: string, keys: string[]) => {
    if (keys.length > 0) warn(file, `unrecognised key(s) ignored: ${keys.join(', ')}`);
  };

  /* ---------- Providers ---------- */
  const providers: Provider[] = [];
  for (const [fileName, value] of Object.entries(raw.providers)) {
    const file = `providers/${fileName}`;
    const id = stripExtension(fileName);
    if (!ID_PATTERN.test(id)) {
      error(file, `file name "${id}" is not a lowercase kebab-case id`);
      continue;
    }
    const parsed = providerSchema.safeParse(value);
    if (!parsed.success) {
      for (const message of formatZodIssues(parsed.error)) error(file, message);
      continue;
    }
    warnUnknownKeys(file, [
      ...unknownKeys(value, providerSchema.shape),
      ...unknownKeysInList((value as { plans?: unknown }).plans, planSchema.shape, 'plans'),
    ]);
    if (parsed.data.id && parsed.data.id !== id) {
      error(file, `id "${parsed.data.id}" does not match the file name "${id}"`);
    }
    const seenPlans = new Set<string>();
    for (const plan of parsed.data.plans) {
      if (seenPlans.has(plan.id)) error(file, `duplicate plan id "${plan.id}"`);
      seenPlans.add(plan.id);
    }
    if (parsed.data.plans.length === 0) warn(file, 'provider has no plans, so it will not appear in the matrix');
    providers.push({ id, name: parsed.data.name, url: parsed.data.url, plans: parsed.data.plans });
  }
  providers.sort(byName);

  /* ---------- Harnesses ---------- */
  const harnesses: Harness[] = [];
  for (const [fileName, value] of Object.entries(raw.harnesses)) {
    const file = `harnesses/${fileName}`;
    const id = stripExtension(fileName);
    if (!ID_PATTERN.test(id)) {
      error(file, `file name "${id}" is not a lowercase kebab-case id`);
      continue;
    }
    const parsed = harnessSchema.safeParse(value);
    if (!parsed.success) {
      for (const message of formatZodIssues(parsed.error)) error(file, message);
      continue;
    }
    warnUnknownKeys(file, unknownKeys(value, harnessSchema.shape));
    if (parsed.data.id && parsed.data.id !== id) {
      error(file, `id "${parsed.data.id}" does not match the file name "${id}"`);
    }
    harnesses.push({
      id,
      name: parsed.data.name,
      url: parsed.data.url,
      open_source: parsed.data.open_source,
      repo_url: parsed.data.repo_url,
      sign_in_methods: parsed.data.sign_in_methods,
    });
  }
  harnesses.sort(byName);

  if (providers.length === 0 && Object.keys(raw.providers).length === 0) {
    error('providers/', 'no provider files found');
  }
  if (harnesses.length === 0 && Object.keys(raw.harnesses).length === 0) {
    error('harnesses/', 'no harness files found');
  }

  /* ---------- URL-space collisions ---------- */
  const providerById = new Map(providers.map((provider) => [provider.id, provider]));
  const harnessById = new Map(harnesses.map((harness) => [harness.id, harness]));
  for (const provider of providers) {
    if (harnessById.has(provider.id)) {
      error(
        `providers/${provider.id}.yaml`,
        `provider id "${provider.id}" collides with harness id "${provider.id}" (both would live at /${provider.id})`,
      );
    }
    if (isReservedRoute(provider.id)) {
      error(`providers/${provider.id}.yaml`, `provider id "${provider.id}" collides with the reserved route /${provider.id}`);
    }
  }
  for (const harness of harnesses) {
    if (isReservedRoute(harness.id)) {
      error(`harnesses/${harness.id}.yaml`, `harness id "${harness.id}" collides with the reserved route /${harness.id}`);
    }
  }

  /* ---------- Pricing ---------- */
  const pricingFile = 'pricing/api.yaml';
  let models: PricingModel[] = [];
  if (raw.pricing === undefined || raw.pricing === null) {
    warn(pricingFile, 'file is missing or empty; no API cost comparison can be shown');
  } else {
    const parsed = pricingSchema.safeParse(raw.pricing);
    if (!parsed.success) {
      for (const message of formatZodIssues(parsed.error)) error(pricingFile, message);
    } else {
      warnUnknownKeys(pricingFile, [
        ...unknownKeys(raw.pricing, pricingSchema.shape),
        ...unknownKeysInList((raw.pricing as { models?: unknown }).models, pricingModelSchema.shape, 'models'),
      ]);
      models = parsed.data.models;
      const seen = new Set<string>();
      for (const model of models) {
        if (seen.has(model.id)) error(pricingFile, `duplicate model id "${model.id}"`);
        seen.add(model.id);
        if (!providerById.has(model.provider)) {
          warn(pricingFile, `model "${model.id}" names provider "${model.provider}", which has no provider file`);
        }
      }
    }
  }
  const modelIds = new Set(models.map((model) => model.id));
  for (const provider of providers) {
    for (const plan of provider.plans) {
      for (const modelId of plan.api_equivalent_models) {
        if (!modelIds.has(modelId)) {
          error(
            `providers/${provider.id}.yaml`,
            `plan "${plan.id}" lists api_equivalent_models id "${modelId}", which is missing from ${pricingFile}`,
          );
        }
      }
    }
  }

  /* ---------- Rules ---------- */
  const rules: Rule[] = [];
  const seenRuleKeys = new Set<string>();
  for (const [fileName, value] of Object.entries(raw.rules)) {
    const file = `rules/${fileName}`;
    const parts = stripExtension(fileName).split('__');
    const [providerId, planId, harnessId] = parts;
    if (parts.length !== 3 || !providerId || !planId || !harnessId || !parts.every((part) => ID_PATTERN.test(part))) {
      error(file, 'file name must be {provider}__{plan}__{harness}.yaml using lowercase kebab-case ids');
      continue;
    }
    const key = `${providerId}/${planId}/${harnessId}`;
    if (seenRuleKeys.has(key)) {
      error(file, `more than one rule file exists for ${key}`);
      continue;
    }
    seenRuleKeys.add(key);

    const provider = providerById.get(providerId);
    if (!provider) {
      error(file, `references provider "${providerId}", which has no file in providers/`);
    } else if (!provider.plans.some((plan) => plan.id === planId)) {
      error(file, `references plan "${planId}", which is not a plan of provider "${providerId}"`);
    }
    const harness = harnessById.get(harnessId);
    if (!harness) error(file, `references harness "${harnessId}", which has no file in harnesses/`);

    const parsed = ruleSchema.safeParse(value);
    if (!parsed.success) {
      for (const message of formatZodIssues(parsed.error)) error(file, message);
      continue;
    }
    warnUnknownKeys(file, [
      ...unknownKeys(value, ruleObjectSchema.shape),
      ...unknownKeysInList((value as { sources?: unknown }).sources, sourceSchema.shape, 'sources'),
    ]);
    const rule = parsed.data;
    if (rule.provider && rule.provider !== providerId) {
      error(file, `provider "${rule.provider}" does not match the file name ("${providerId}")`);
    }
    if (rule.plan && rule.plan !== planId) error(file, `plan "${rule.plan}" does not match the file name ("${planId}")`);
    if (rule.harness && rule.harness !== harnessId) {
      error(file, `harness "${rule.harness}" does not match the file name ("${harnessId}")`);
    }

    if (isStale(rule.last_verified, today)) {
      warn(file, `stale: last_verified ${rule.last_verified} is more than ${STALE_AFTER_DAYS} days before ${today}`);
    }
    if (rule.status === 'pilot' && !rule.pilot_ends) warn(file, 'status is "pilot" but pilot_ends is not set');
    if (rule.status !== 'pilot' && rule.pilot_ends) warn(file, `pilot_ends is set but status is "${rule.status}"`);
    if (rule.status === 'pilot' && isPast(rule.pilot_ends, today)) {
      warn(file, `the pilot ended on ${rule.pilot_ends}; this rule needs updating`);
    }
    if (rule.status === 'not-supported' && rule.sign_in_method && rule.sign_in_method !== 'none') {
      warn(file, `status is "not-supported", so sign_in_method should be "none" (found "${rule.sign_in_method}")`);
    }
    if (rule.status === 'unknown') {
      // An unknown rule file means "checked on last_verified, no official statement found".
      if (!rule.last_verified) warn(file, 'an "unknown" rule file should set last_verified to the date it was checked');
      if (!rule.summary) warn(file, 'an "unknown" rule file should have a summary saying what was checked');
    }
    if (
      harness &&
      rule.status !== 'not-supported' &&
      rule.sign_in_method &&
      rule.sign_in_method !== 'none' &&
      !harness.sign_in_methods.includes(rule.sign_in_method)
    ) {
      warn(
        file,
        `sign_in_method "${rule.sign_in_method}" is not listed in sign_in_methods of harness "${harnessId}"`,
      );
    }

    rules.push({
      provider: providerId,
      plan: planId,
      harness: harnessId,
      status: rule.status,
      sign_in_method: rule.sign_in_method ?? 'none',
      summary: rule.summary ?? '',
      how_to: rule.how_to,
      pilot_ends: rule.pilot_ends,
      ban_risk_notes: rule.ban_risk_notes,
      sources: rule.sources,
      last_verified: rule.last_verified,
      researched: true,
    });
  }

  /* ---------- Changes ---------- */
  const changesFile = 'changes.yaml';
  let changes: Change[] = [];
  if (raw.changes === undefined || raw.changes === null) {
    warn(changesFile, 'file is missing or empty; the changelog and RSS feed will be empty');
  } else {
    // The contract is a bare list; a `changes:` wrapper is tolerated.
    const list = isRecord(raw.changes) && Array.isArray(raw.changes.changes) ? raw.changes.changes : raw.changes;
    const parsed = changesSchema.safeParse(list);
    if (!parsed.success) {
      for (const message of formatZodIssues(parsed.error)) error(changesFile, message);
    } else {
      warnUnknownKeys(changesFile, unknownKeysInList(list, changeSchema.shape, ''));
      changes = parsed.data;
      for (const change of changes) {
        const label = `"${change.title}" (${change.date})`;
        const provider = providerById.get(change.provider);
        if (!provider) {
          warn(changesFile, `${label} names provider "${change.provider}", which has no provider file`);
        }
        for (const planId of change.plans) {
          if (provider && !provider.plans.some((plan) => plan.id === planId)) {
            warn(changesFile, `${label} names plan "${planId}", which is not a plan of "${change.provider}"`);
          }
        }
        for (const harnessId of change.harnesses) {
          if (!harnessById.has(harnessId)) {
            warn(changesFile, `${label} names harness "${harnessId}", which has no harness file`);
          }
        }
      }
    }
  }
  // Newest first; entries with the same date keep their file order.
  changes = changes
    .map((change, index) => ({ change, index }))
    .sort((a, b) => (a.change.date === b.change.date ? a.index - b.index : a.change.date < b.change.date ? 1 : -1))
    .map(({ change }) => change);

  return { data: { providers, harnesses, rules, models, changes }, errors, warnings };
}

export function formatIssues(issues: DataIssue[]): string {
  return issues.map((issue) => `  - ${issue.file}: ${issue.message}`).join('\n');
}
