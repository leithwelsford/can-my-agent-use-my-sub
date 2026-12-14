import { z } from 'zod';

/**
 * Zod schemas for the data contract shared with the research session.
 *
 * data/providers/{id}.yaml                         name, url, plans[]
 * data/harnesses/{id}.yaml                         name, url, open_source, repo_url?, sign_in_methods[]
 * data/rules/{provider}__{plan}__{harness}.yaml    status, sign_in_method, summary, sources[], ...
 * data/pricing/api.yaml                            models[]
 * data/changes.yaml                                list of changes
 */

export const STATUSES = [
  'allowed',
  'pilot',
  'extra-usage',
  'grey',
  'prohibited',
  'api-only',
  'not-supported',
  'unknown',
] as const;
export type Status = (typeof STATUSES)[number];

export const SIGN_IN_METHODS = ['oauth', 'api-key', 'cli-login-reuse', 'official-sdk', 'none'] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

/** Lowercase kebab-case. Because `_` is not allowed, an id can never contain `__`. */
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Pricing model ids never appear in URLs, so version dots are tolerated (e.g. `model-4.5`). */
export const MODEL_ID_PATTERN = /^[a-z0-9]+(?:[-.][a-z0-9]+)*$/;

export const idSchema = z
  .string()
  .regex(ID_PATTERN, 'must be a lowercase kebab-case id (a-z, 0-9 and single hyphens)');

const modelIdSchema = z
  .string()
  .regex(MODEL_ID_PATTERN, 'must be a lowercase model id (a-z, 0-9, hyphens and dots)');

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** ISO `YYYY-MM-DD`. A YAML timestamp that was parsed into a Date is converted back. */
const isoDateSchema = z.preprocess(
  (value) => (value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : value),
  z.string().refine(isRealIsoDate, 'must be a real date written as YYYY-MM-DD'),
);

const urlSchema = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}, 'must be an http(s) URL');

const textSchema = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value.length > 0, 'must not be empty');

/** Treat `null` and blank strings as "not provided" for optional fields. */
const blankToUndefined = (value: unknown) =>
  value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value;

const optionalText = z.preprocess(blankToUndefined, textSchema.optional());
const optionalDate = z.preprocess(blankToUndefined, isoDateSchema.optional());
const optionalUrl = z.preprocess(blankToUndefined, urlSchema.optional());
const optionalId = z.preprocess(blankToUndefined, idSchema.optional());

export const planSchema = z.object({
  id: idSchema,
  name: textSchema,
  price_usd_month: z.number().nonnegative(),
  billing_notes: z.preprocess((value) => (value === null || value === undefined ? '' : value), z.string()),
  api_equivalent_models: z.preprocess(
    (value) => (value === null || value === undefined ? [] : value),
    z.array(modelIdSchema),
  ),
});

export const providerSchema = z.object({
  /** Optional; when present it must equal the file name. */
  id: optionalId,
  name: textSchema,
  url: urlSchema,
  plans: z.array(planSchema),
});

export const harnessSchema = z.object({
  /** Optional; when present it must equal the file name. */
  id: optionalId,
  name: textSchema,
  url: urlSchema,
  open_source: z.boolean(),
  repo_url: optionalUrl,
  sign_in_methods: z.array(z.enum(SIGN_IN_METHODS)),
});

export const sourceSchema = z.object({
  url: urlSchema,
  quote: textSchema,
  retrieved: isoDateSchema,
});

export const ruleObjectSchema = z.object({
  /** Optional echoes of the file name; when present they must match it. */
  provider: optionalId,
  plan: optionalId,
  harness: optionalId,
  status: z.enum(STATUSES),
  sign_in_method: z.preprocess(blankToUndefined, z.enum(SIGN_IN_METHODS).optional()),
  summary: optionalText,
  how_to: optionalText,
  pilot_ends: optionalDate,
  ban_risk_notes: optionalText,
  sources: z.preprocess((value) => (value === null || value === undefined ? [] : value), z.array(sourceSchema)),
  last_verified: optionalDate,
});

/**
 * A rule with any status except `unknown` must be sourced and fully described.
 * This is the "never fill a cell from memory" rule: no source means `unknown`.
 * It applies to `not-supported` too, which is a sourced claim like the others.
 *
 * An `unknown` rule *file* means "checked on `last_verified`, no official statement
 * found"; no file at all means "not yet researched".
 */
export const ruleSchema = ruleObjectSchema.superRefine((rule, ctx) => {
  if (rule.status === 'unknown') return;
  if (rule.sources.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['sources'],
      message: `a rule with status "${rule.status}" needs at least one source ({url, quote, retrieved}); without a source the status must be "unknown"`,
    });
  }
  if (!rule.sign_in_method) {
    ctx.addIssue({ code: 'custom', path: ['sign_in_method'], message: 'is required unless status is "unknown"' });
  }
  if (!rule.summary) {
    ctx.addIssue({ code: 'custom', path: ['summary'], message: 'is required unless status is "unknown"' });
  }
  if (!rule.last_verified) {
    ctx.addIssue({ code: 'custom', path: ['last_verified'], message: 'is required unless status is "unknown"' });
  }
});

export const pricingModelSchema = z.object({
  id: modelIdSchema,
  provider: idSchema,
  name: textSchema,
  input_usd_per_mtok: z.number().nonnegative(),
  output_usd_per_mtok: z.number().nonnegative(),
  source_url: urlSchema,
  retrieved: isoDateSchema,
});

export const pricingSchema = z.object({
  models: z.array(pricingModelSchema),
});

export const changeSchema = z.object({
  date: isoDateSchema,
  title: textSchema,
  summary: textSchema,
  provider: idSchema,
  plans: z.preprocess((value) => (value === null || value === undefined ? [] : value), z.array(idSchema)),
  harnesses: z.preprocess((value) => (value === null || value === undefined ? [] : value), z.array(idSchema)),
  source_url: urlSchema,
});

export const changesSchema = z.array(changeSchema);

/* ---------- Normalised types used by the rest of the site ---------- */

export type Plan = z.output<typeof planSchema>;

export interface Provider {
  id: string;
  name: string;
  url: string;
  plans: Plan[];
}

export interface Harness {
  id: string;
  name: string;
  url: string;
  open_source: boolean;
  repo_url?: string;
  sign_in_methods: SignInMethod[];
}

export type Source = z.output<typeof sourceSchema>;

export interface Rule {
  provider: string;
  plan: string;
  harness: string;
  status: Status;
  sign_in_method: SignInMethod;
  summary: string;
  how_to?: string;
  pilot_ends?: string;
  ban_risk_notes?: string;
  sources: Source[];
  last_verified?: string;
  /**
   * True when a rule file exists. Only matters for `unknown`: with a file it means
   * "checked, no official statement found"; without one, "not yet researched".
   */
  researched: boolean;
}

export type PricingModel = z.output<typeof pricingModelSchema>;
export type Change = z.output<typeof changeSchema>;

export interface SiteData {
  providers: Provider[];
  harnesses: Harness[];
  /** Only rules that have a file. A plan and harness pair with no rule is `unknown`. */
  rules: Rule[];
  models: PricingModel[];
  /** Newest first. */
  changes: Change[];
}
