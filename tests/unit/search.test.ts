import { describe, expect, it } from 'vitest';
import { searchMatrix, searchWords, type SearchIndex } from '@/lib/search';
import { pilotEnded, worksWithoutExtraCost } from '@/lib/status';

const plan = (providerId: string, providerName: string, planId: string, planName: string) => ({ providerId, providerName, planId, planName });

const plans = [
  plan('anthropic', 'Anthropic', 'pro', 'Claude Pro'),
  plan('anthropic', 'Anthropic', 'max', 'Claude Max'),
  plan('openai', 'OpenAI', 'plus', 'ChatGPT Plus'),
  plan('openai', 'OpenAI', 'pro', 'ChatGPT Pro'),
  plan('github', 'GitHub', 'pro', 'GitHub Copilot Pro'),
  plan('github', 'GitHub', 'pro-plus', 'GitHub Copilot Pro+'),
];
const harnesses = [
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'codex', name: 'Codex CLI' },
  { id: 'pi', name: 'Pi' },
  { id: 'omp', name: 'omp (oh-my-pi)' },
  { id: 'grok-build', name: 'Grok Build (formerly Cursor)' },
  { id: 'openclaw', name: 'OpenClaw' },
];
const texts: Record<string, string> = {
  'anthropic/pro/openclaw': 'allowed cli login reuse https://code.claude.com/docs api key',
  'openai/plus/codex': 'allowed oauth sign-in with chatgpt',
  'github/pro/pi': 'grey area use an api key instead',
};
const index: SearchIndex = { plans, harnesses, text: (key) => texts[key] ?? 'unknown api' };

const keys = (query: string) => [...searchMatrix(query, index).keys].sort();

describe('searchWords', () => {
  it('lower-cases, splits on punctuation and keeps + and version dots', () => {
    expect(searchWords('GitHub Copilot Pro+ (v5.5).')).toEqual(['github', 'copilot', 'pro+', 'v5.5']);
  });
});

describe('searchMatrix', () => {
  it('filters nothing for an empty query', () => {
    expect(searchMatrix('   ', index)).toEqual({ mode: 'all', keys: new Set() });
  });

  it('answers a plan and a harness named together with exactly that cell', () => {
    const result = searchMatrix('ChatGPT Plus Codex', index);
    expect(result.mode).toBe('names');
    expect([...result.keys]).toEqual(['openai/plus/codex']);
  });

  it('treats a plan name as that plan only, across every harness', () => {
    expect(keys('Claude Pro')).toEqual(harnesses.map((harness) => `anthropic/pro/${harness.id}`).sort());
  });

  it('treats a harness name as that harness only, and never matches inside another word', () => {
    // "pi" is the Pi harness: not "API" in a rule, and not oh-my-pi.
    expect(keys('Pi')).toEqual(plans.map((p) => `${p.providerId}/${p.planId}/pi`).sort());
    expect(keys('OpenClaw')).toEqual(plans.map((p) => `${p.providerId}/${p.planId}/openclaw`).sort());
  });

  it('prefers the longer name when names overlap', () => {
    expect(keys('claude code')).toEqual(plans.map((p) => `${p.providerId}/${p.planId}/claude-code`).sort());
  });

  it('knows a harness by its id, its bracketed former name and a plan by its short name', () => {
    expect(keys('cursor')).toEqual(plans.map((p) => `${p.providerId}/${p.planId}/grok-build`).sort());
    expect(keys('oh my pi')).toEqual(plans.map((p) => `${p.providerId}/${p.planId}/omp`).sort());
    expect(keys('copilot pro codex')).toEqual(['github/pro/codex']);
  });

  it('lets extra words narrow within a named plan', () => {
    expect(keys('claude pro allowed')).toEqual(['anthropic/pro/openclaw']);
  });

  it('matches the start of a name while it is being typed', () => {
    const result = searchMatrix('copil', index);
    expect(result.mode).toBe('names');
    expect([...result.keys].every((key) => key.startsWith('github/'))).toBe(true);
    expect(result.keys.size).toBe(2 * harnesses.length);
  });

  it('falls back to the rule text only when no name matches', () => {
    const result = searchMatrix('oauth', index);
    expect(result.mode).toBe('text');
    expect([...result.keys]).toEqual(['openai/plus/codex']);
  });

  it('returns no cells for nonsense', () => {
    expect(searchMatrix('zzz-no-such-thing-zzz', index).keys.size).toBe(0);
  });
});

describe('pilot expiry', () => {
  const pilot = { status: 'pilot' as const, pilot_ends: '2027-01-09' };

  it('counts a pilot as free until its end date has passed', () => {
    expect(pilotEnded(pilot, '2027-01-09')).toBe(false);
    expect(worksWithoutExtraCost(pilot, '2027-01-09')).toBe(true);
    expect(pilotEnded(pilot, '2027-01-10')).toBe(true);
    expect(worksWithoutExtraCost(pilot, '2027-01-10')).toBe(false);
  });

  it('leaves other statuses alone', () => {
    expect(worksWithoutExtraCost({ status: 'allowed' }, '2030-01-01')).toBe(true);
    expect(worksWithoutExtraCost({ status: 'grey' }, '2026-01-01')).toBe(false);
    expect(pilotEnded({ status: 'allowed', pilot_ends: '2020-01-01' }, '2026-01-01')).toBe(false);
  });
});
