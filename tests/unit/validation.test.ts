import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { unknownRule } from '@/lib/data';
import { loadDataDir, readRawDataset, resolveDataDir, SAMPLE_DATA_DIR } from '@/lib/data/load';
import { STATUSES } from '@/lib/data/schema';
import { validateDataset, type RawDataset } from '@/lib/data/validate';
import { RESERVED_ROUTES } from '@/lib/routes';
import { cellLabel, STATUS_META, verificationText } from '@/lib/status';

const FIXTURES = path.resolve(SAMPLE_DATA_DIR);
const TODAY = '2026-12-12';

/** A fresh, mutable copy of the (valid) sample dataset. */
function fixtures(): RawDataset {
  const { raw, errors } = readRawDataset(FIXTURES);
  expect(errors).toEqual([]);
  return structuredClone(raw);
}

type Obj = Record<string, unknown>;
const rule = (raw: RawDataset, name: string) => raw.rules[`${name}.yaml`] as Obj;
const messages = (issues: { file: string; message: string }[]) => issues.map((issue) => `${issue.file}: ${issue.message}`);
const validate = (raw: RawDataset) => validateDataset(raw, { today: TODAY });

describe('sample fixtures', () => {
  it('are valid', () => {
    const result = validate(fixtures());
    expect(messages(result.errors)).toEqual([]);
    expect(result.data.providers.map((provider) => provider.id)).toEqual(['acme-ai', 'globex', 'initech']);
    expect(result.data.harnesses).toHaveLength(5);
    expect(result.data.rules).toHaveLength(26);
  });

  it('exercise every status', () => {
    const statuses = new Set(validate(fixtures()).data.rules.map((item) => item.status));
    expect([...statuses].sort()).toEqual([...STATUSES].sort());
  });

  it('are clearly fake: every URL points at example.com', () => {
    const { data } = validate(fixtures());
    const urls = [
      ...data.providers.map((provider) => provider.url),
      ...data.harnesses.flatMap((harness) => [harness.url, harness.repo_url ?? harness.url]),
      ...data.rules.flatMap((item) => item.sources.map((source) => source.url)),
      ...data.models.map((model) => model.source_url),
      ...data.changes.map((change) => change.source_url),
    ];
    expect(urls.length).toBeGreaterThan(30);
    for (const url of urls) expect(new URL(url).host).toBe('example.com');
  });

  it('load from disk through loadDataDir', () => {
    const result = loadDataDir(FIXTURES, { today: TODAY });
    expect(result.errors).toEqual([]);
    expect(result.data.changes[0]!.date >= result.data.changes.at(-1)!.date).toBe(true);
  });
});

describe('build-failing: a non-unknown rule must have a source', () => {
  it.each(STATUSES.filter((status) => status !== 'unknown'))('fails when a "%s" rule has an empty sources list', (status) => {
    const raw = fixtures();
    Object.assign(rule(raw, 'acme-ai__plus__example-code'), { status, sources: [] });
    const result = validate(raw);
    expect(messages(result.errors)).toEqual([
      expect.stringMatching(/^rules\/acme-ai__plus__example-code\.yaml: sources: a rule with status ".+" needs at least one source/),
    ]);
  });

  it('fails when sources is missing altogether', () => {
    const raw = fixtures();
    delete rule(raw, 'acme-ai__plus__example-code').sources;
    expect(messages(validate(raw).errors).join('\n')).toContain('needs at least one source');
  });

  it('fails when a source has no quote, URL or retrieved date', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').sources = [{ url: 'https://example.com/terms' }];
    const errors = messages(validate(raw).errors).join('\n');
    expect(errors).toContain('sources.0.quote');
    expect(errors).toContain('sources.0.retrieved');
  });

  it('allows an "unknown" rule with no source, and only warns when it does not say what was checked', () => {
    const raw = fixtures();
    raw.rules['initech__team__sample-sdk.yaml'] = { status: 'unknown' };
    const result = validate(raw);
    expect(messages(result.errors)).toEqual([]);
    expect(result.data.rules.find((item) => item.provider === 'initech' && item.harness === 'sample-sdk')).toMatchObject({
      status: 'unknown',
      sign_in_method: 'none',
      summary: '',
      sources: [],
      researched: true,
    });
    expect(messages(result.warnings)).toEqual(
      expect.arrayContaining([
        'rules/initech__team__sample-sdk.yaml: an "unknown" rule file should set last_verified to the date it was checked',
        'rules/initech__team__sample-sdk.yaml: an "unknown" rule file should have a summary saying what was checked',
      ]),
    );
  });

  it('fails when a non-unknown rule lacks summary, sign_in_method or last_verified', () => {
    const raw = fixtures();
    const target = rule(raw, 'acme-ai__plus__example-code');
    delete target.summary;
    delete target.sign_in_method;
    delete target.last_verified;
    const errors = messages(validate(raw).errors).join('\n');
    expect(errors).toContain('summary: is required');
    expect(errors).toContain('sign_in_method: is required');
    expect(errors).toContain('last_verified: is required');
  });
});

describe('the not-supported status', () => {
  const NOT_SUPPORTED = 'initech__team__mock-pilot';

  it('is part of the contract', () => {
    expect(STATUSES).toContain('not-supported');
  });

  it('is accepted when it has a source, a summary, last_verified and sign_in_method "none"', () => {
    const result = validate(fixtures());
    expect(messages(result.errors)).toEqual([]);
    expect(result.warnings.filter((issue) => issue.file.includes(NOT_SUPPORTED))).toEqual([]);
    expect(result.data.rules.find((item) => item.provider === 'initech' && item.harness === 'mock-pilot')).toMatchObject({
      status: 'not-supported',
      sign_in_method: 'none',
      researched: true,
    });
  });

  it('fails the build when it has no source', () => {
    const raw = fixtures();
    rule(raw, NOT_SUPPORTED).sources = [];
    expect(messages(validate(raw).errors)).toEqual([
      `rules/${NOT_SUPPORTED}.yaml: sources: a rule with status "not-supported" needs at least one source ({url, quote, retrieved}); without a source the status must be "unknown"`,
    ]);
  });

  it('fails the build when sources is missing altogether', () => {
    const raw = fixtures();
    delete rule(raw, NOT_SUPPORTED).sources;
    expect(messages(validate(raw).errors).join('\n')).toContain('a rule with status "not-supported" needs at least one source');
  });

  it('fails the build without a summary or last_verified', () => {
    const raw = fixtures();
    delete rule(raw, NOT_SUPPORTED).summary;
    delete rule(raw, NOT_SUPPORTED).last_verified;
    expect(messages(validate(raw).errors)).toEqual([
      `rules/${NOT_SUPPORTED}.yaml: summary: is required unless status is "unknown"`,
      `rules/${NOT_SUPPORTED}.yaml: last_verified: is required unless status is "unknown"`,
    ]);
  });

  it('warns, without failing, when sign_in_method is not "none"', () => {
    const raw = fixtures();
    rule(raw, NOT_SUPPORTED).sign_in_method = 'oauth';
    const result = validate(raw);
    expect(result.errors).toEqual([]);
    expect(messages(result.warnings)).toContain(
      `rules/${NOT_SUPPORTED}.yaml: status is "not-supported", so sign_in_method should be "none" (found "oauth")`,
    );
  });
});

describe('the two kinds of unknown', () => {
  it('marks a rule file with status "unknown" as researched, with the date it was checked', () => {
    const { data, warnings } = validate(fixtures());
    const checked = data.rules.find((item) => item.provider === 'globex' && item.plan === 'starter' && item.harness === 'sample-sdk');
    expect(checked).toMatchObject({ status: 'unknown', researched: true, last_verified: '2026-12-01' });
    expect(checked!.summary).not.toBe('');
    expect(warnings.filter((issue) => issue.file.includes('globex__starter__sample-sdk'))).toEqual([]);
  });

  it('gives a cell with no rule file the "not yet researched" placeholder', () => {
    expect(unknownRule('globex', 'pro', 'mock-pilot')).toEqual({
      provider: 'globex',
      plan: 'pro',
      harness: 'mock-pilot',
      status: 'unknown',
      sign_in_method: 'none',
      summary: '',
      sources: [],
      researched: false,
    });
    expect(validate(fixtures()).data.rules.some((item) => item.provider === 'globex' && item.plan === 'pro' && item.harness === 'mock-pilot')).toBe(false);
  });

  it('words the two kinds differently', () => {
    expect(cellLabel({ status: 'unknown', researched: false })).toBe('Not yet researched');
    expect(cellLabel({ status: 'unknown', researched: true })).toBe('No official statement found');
    expect(cellLabel({ status: 'not-supported', researched: true })).toBe('Not supported');
    expect(verificationText({ status: 'unknown', researched: false })).toBe('Not yet researched');
    expect(verificationText({ status: 'unknown', researched: true, last_verified: '2026-12-01' })).toBe(
      'No official statement found, checked 1 Dec 2026',
    );
    expect(verificationText({ status: 'not-supported', researched: true, last_verified: '2026-12-08' })).toBe('Verified 8 Dec 2026');
  });

  it('never counts "not-supported" or "unknown" as working without extra cost', () => {
    expect(STATUS_META['not-supported'].noExtraCost).toBe(false);
    expect(STATUS_META.unknown.noExtraCost).toBe(false);
    expect(STATUSES.filter((status) => STATUS_META[status].noExtraCost)).toEqual(['allowed', 'pilot']);
  });
});

describe('build-failing: a rule must reference things that exist', () => {
  const moveRule = (raw: RawDataset, from: string, to: string) => {
    raw.rules[`${to}.yaml`] = raw.rules[`${from}.yaml`];
    delete raw.rules[`${from}.yaml`];
  };

  it('fails for a provider that does not exist', () => {
    const raw = fixtures();
    moveRule(raw, 'acme-ai__plus__example-code', 'nobody__plus__example-code');
    expect(messages(validate(raw).errors)).toEqual([
      'rules/nobody__plus__example-code.yaml: references provider "nobody", which has no file in providers/',
    ]);
  });

  it('fails for a plan that does not exist on that provider', () => {
    const raw = fixtures();
    moveRule(raw, 'acme-ai__plus__example-code', 'acme-ai__ultra__example-code');
    expect(messages(validate(raw).errors)).toEqual([
      'rules/acme-ai__ultra__example-code.yaml: references plan "ultra", which is not a plan of provider "acme-ai"',
    ]);
  });

  it('fails for a harness that does not exist', () => {
    const raw = fixtures();
    moveRule(raw, 'acme-ai__plus__example-code', 'acme-ai__plus__ghost-harness');
    expect(messages(validate(raw).errors)).toEqual([
      'rules/acme-ai__plus__ghost-harness.yaml: references harness "ghost-harness", which has no file in harnesses/',
    ]);
  });

  it.each(['acme-ai__plus.yaml', 'acme-ai__plus__example-code__extra.yaml', 'Acme__plus__example-code.yaml', 'acme_ai__plus__example-code.yaml'])(
    'fails for the badly named rule file %s',
    (fileName) => {
      const raw = fixtures();
      raw.rules[fileName] = raw.rules['acme-ai__plus__example-code.yaml'];
      expect(messages(validate(raw).errors)).toEqual([
        `rules/${fileName}: file name must be {provider}__{plan}__{harness}.yaml using lowercase kebab-case ids`,
      ]);
    },
  );

  it('fails when the file content names a different cell than the file name', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').harness = 'demo-shell';
    expect(messages(validate(raw).errors)).toEqual([
      'rules/acme-ai__plus__example-code.yaml: harness "demo-shell" does not match the file name ("example-code")',
    ]);
  });
});

describe('build-failing: api_equivalent_models must exist in the pricing file', () => {
  it('fails for a model id that is missing from pricing/api.yaml', () => {
    const raw = fixtures();
    const plans = (raw.providers['acme-ai.yaml'] as { plans: { api_equivalent_models: string[] }[] }).plans;
    plans[0]!.api_equivalent_models = ['acme-small-1', 'not-priced'];
    expect(messages(validate(raw).errors)).toEqual([
      'providers/acme-ai.yaml: plan "plus" lists api_equivalent_models id "not-priced", which is missing from pricing/api.yaml',
    ]);
  });

  it('fails when the pricing file is missing but plans reference models', () => {
    const raw = fixtures();
    raw.pricing = undefined;
    const result = validate(raw);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.every((issue) => issue.message.includes('is missing from pricing/api.yaml'))).toBe(true);
  });

  it('fails for duplicate model ids', () => {
    const raw = fixtures();
    const pricing = raw.pricing as { models: Obj[] };
    pricing.models.push({ ...pricing.models[0]! });
    expect(messages(validate(raw).errors)).toEqual(['pricing/api.yaml: duplicate model id "acme-large-1"']);
  });
});

describe('build-failing: ids must not collide in the top-level URL space', () => {
  it('fails when a provider id equals a harness id', () => {
    const raw = fixtures();
    raw.harnesses['globex.yaml'] = raw.harnesses['mock-pilot.yaml'];
    expect(messages(validate(raw).errors)).toEqual([
      'providers/globex.yaml: provider id "globex" collides with harness id "globex" (both would live at /globex)',
    ]);
  });

  it.each(RESERVED_ROUTES)('fails when a provider id is the reserved route "%s"', (route) => {
    const raw = fixtures();
    raw.providers[`${route}.yaml`] = { name: 'Clash', url: 'https://example.com/clash', plans: [] };
    expect(messages(validate(raw).errors)).toEqual([
      `providers/${route}.yaml: provider id "${route}" collides with the reserved route /${route}`,
    ]);
  });

  it.each(['changes', 'sponsor', 'report', 'og'])('fails when a harness id is the reserved route "%s"', (route) => {
    const raw = fixtures();
    raw.harnesses[`${route}.yaml`] = raw.harnesses['mock-pilot.yaml'];
    expect(messages(validate(raw).errors)).toEqual([
      `harnesses/${route}.yaml: harness id "${route}" collides with the reserved route /${route}`,
    ]);
  });

  it('reserves the routes named in the contract', () => {
    expect(RESERVED_ROUTES).toEqual(expect.arrayContaining(['changes', 'sponsor', 'report', 'og']));
  });
});

describe('stale rules warn but never fail', () => {
  it('warns when last_verified is more than 30 days old', () => {
    const result = validate(fixtures());
    expect(result.errors).toEqual([]);
    expect(messages(result.warnings)).toEqual([
      'rules/acme-ai__max__sample-sdk.yaml: stale: last_verified 2026-09-15 is more than 30 days before 2026-12-12',
    ]);
  });

  it('treats exactly 30 days as fresh and 31 days as stale', () => {
    const at = (lastVerified: string) => {
      const raw = fixtures();
      rule(raw, 'acme-ai__plus__example-code').last_verified = lastVerified;
      return validate(raw).warnings.filter((issue) => issue.file.includes('acme-ai__plus__example-code'));
    };
    expect(at('2026-11-12')).toEqual([]);
    expect(at('2026-11-11')).toHaveLength(1);
  });

  it('warns about a pilot that has ended, without failing', () => {
    const raw = fixtures();
    rule(raw, 'globex__ultra__example-code').pilot_ends = '2026-12-01';
    const result = validate(raw);
    expect(result.errors).toEqual([]);
    expect(messages(result.warnings)).toContain(
      'rules/globex__ultra__example-code.yaml: the pilot ended on 2026-12-01; this rule needs updating',
    );
  });
});

describe('schema details', () => {
  it('rejects a status outside the contract', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').status = 'maybe';
    expect(messages(validate(raw).errors).join('\n')).toMatch(/acme-ai__plus__example-code\.yaml: status:/);
  });

  it('rejects a sign_in_method outside the contract', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').sign_in_method = 'password';
    expect(messages(validate(raw).errors).join('\n')).toMatch(/acme-ai__plus__example-code\.yaml: sign_in_method:/);
  });

  it.each(['09/12/2026', '2026-13-01', '2026-02-30', '2026-12-9'])('rejects the non-ISO date %s', (date) => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').last_verified = date;
    expect(messages(validate(raw).errors)).toEqual([
      'rules/acme-ai__plus__example-code.yaml: last_verified: must be a real date written as YYYY-MM-DD',
    ]);
  });

  it('accepts a YAML timestamp that a parser turned into a Date', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').last_verified = new Date('2026-12-08T00:00:00Z');
    const result = validate(raw);
    expect(result.errors).toEqual([]);
    expect(result.data.rules.find((item) => item.plan === 'plus' && item.harness === 'example-code')!.last_verified).toBe('2026-12-08');
  });

  it('rejects provider and harness file names that are not kebab-case ids', () => {
    const raw = fixtures();
    raw.providers['Bad_Name.yaml'] = raw.providers['initech.yaml'];
    raw.harnesses['Also Bad.yaml'] = raw.harnesses['mock-pilot.yaml'];
    expect(messages(validate(raw).errors)).toEqual([
      'providers/Bad_Name.yaml: file name "Bad_Name" is not a lowercase kebab-case id',
      'harnesses/Also Bad.yaml: file name "Also Bad" is not a lowercase kebab-case id',
    ]);
  });

  it('rejects a plan id that is not kebab-case and duplicate plan ids', () => {
    const raw = fixtures();
    const provider = raw.providers['initech.yaml'] as { plans: Obj[] };
    provider.plans.push({ ...provider.plans[0]! }, { ...provider.plans[0]!, id: 'Team__Two' });
    const errors = messages(validate(raw).errors).join('\n');
    expect(errors).toContain('plans.2.id: must be a lowercase kebab-case id');
  });

  it('rejects a missing price and a non-boolean open_source', () => {
    const raw = fixtures();
    delete (raw.providers['initech.yaml'] as { plans: Obj[] }).plans[0]!.price_usd_month;
    (raw.harnesses['mock-pilot.yaml'] as Obj).open_source = 'no';
    const errors = messages(validate(raw).errors).join('\n');
    expect(errors).toContain('providers/initech.yaml: plans.0.price_usd_month');
    expect(errors).toContain('harnesses/mock-pilot.yaml: open_source');
  });

  it('warns about unrecognised keys instead of failing', () => {
    const raw = fixtures();
    rule(raw, 'acme-ai__plus__example-code').ban_risk_note = 'typo of ban_risk_notes';
    const result = validate(raw);
    expect(result.errors).toEqual([]);
    expect(messages(result.warnings)).toContain(
      'rules/acme-ai__plus__example-code.yaml: unrecognised key(s) ignored: ban_risk_note',
    );
  });

  it('accepts changes.yaml as a bare list and sorts it newest first', () => {
    const raw = fixtures();
    (raw.changes as Obj[]).reverse();
    const dates = validate(raw).data.changes.map((change) => change.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('rejects a change without a source_url', () => {
    const raw = fixtures();
    delete (raw.changes as Obj[])[0]!.source_url;
    expect(messages(validate(raw).errors).join('\n')).toContain('changes.yaml: 0.source_url');
  });

  it('fails when there are no providers or harnesses at all', () => {
    const result = validate({ providers: {}, harnesses: {}, rules: {}, pricing: undefined, changes: undefined });
    expect(messages(result.errors)).toEqual(['providers/: no provider files found', 'harnesses/: no harness files found']);
  });
});

describe('reading from disk', () => {
  const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cmaums-'));

  it('reports a YAML syntax error as a build-failing error', () => {
    const dir = tempDir();
    fs.cpSync(FIXTURES, dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'rules', 'acme-ai__plus__example-code.yaml'), 'status: [unclosed\n');
    const result = loadDataDir(dir, { today: TODAY });
    expect(messages(result.errors).join('\n')).toContain('rules/acme-ai__plus__example-code.yaml: could not be parsed as YAML');
  });

  it('falls back to the sample fixtures only when data/ is absent', () => {
    const cwd = tempDir();
    expect(resolveDataDir(cwd, {})).toEqual({ dir: path.join(cwd, SAMPLE_DATA_DIR), isSample: true });

    fs.mkdirSync(path.join(cwd, 'data'));
    expect(resolveDataDir(cwd, {})).toEqual({ dir: path.join(cwd, 'data'), isSample: false });
  });

  it('honours DATA_DIR and still flags the fixtures as sample data', () => {
    const cwd = tempDir();
    fs.mkdirSync(path.join(cwd, 'data'));
    expect(resolveDataDir(cwd, { DATA_DIR: 'elsewhere' })).toEqual({ dir: path.join(cwd, 'elsewhere'), isSample: false });
    expect(resolveDataDir(cwd, { DATA_DIR: SAMPLE_DATA_DIR })).toEqual({ dir: path.join(cwd, SAMPLE_DATA_DIR), isSample: true });
  });
});
