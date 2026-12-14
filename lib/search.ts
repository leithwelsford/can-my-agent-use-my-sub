/**
 * Matrix search. A query is read as names first: "ChatGPT Plus Codex" means that
 * plan in that harness, not every cell whose sources happen to mention those words.
 * Only when no plan or harness name matches does it fall back to the full text of
 * the rules. Matching is always on whole words or word starts, so "pi" finds the
 * Pi harness and never the middle of "API".
 *
 * Everything here is pure, so it can be unit-tested without a browser.
 */

export interface SearchPlan {
  providerId: string;
  providerName: string;
  planId: string;
  planName: string;
}

export interface SearchHarness {
  id: string;
  name: string;
}

export interface SearchIndex {
  plans: SearchPlan[];
  harnesses: SearchHarness[];
  /** Full searchable text for a cell (rule, notes, sources), keyed by `provider/plan/harness`. */
  text: (key: string) => string;
}

export type SearchMode = 'all' | 'names' | 'text';

export interface SearchResult {
  /** `all` means there is no query, so nothing is filtered. */
  mode: SearchMode;
  /** Keys of the matching cells. Empty when `mode` is `all`. */
  keys: ReadonlySet<string>;
}

const cellKey = (plan: SearchPlan, harness: SearchHarness) => `${plan.providerId}/${plan.planId}/${harness.id}`;

/** Lower-cased words, keeping `+` and `.` so "Pro+" and "5.5" survive. */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+.]+/g, ' ')
    .split(' ')
    .map((word) => word.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);
}

/** True when `phrase` appears in `words` as a run of whole words. Returns the start index, or -1. */
function findPhrase(words: string[], phrase: string[]): number {
  if (phrase.length === 0 || phrase.length > words.length) return -1;
  for (let start = 0; start <= words.length - phrase.length; start += 1) {
    if (phrase.every((word, offset) => words[start + offset] === word)) return start;
  }
  return -1;
}

/** Every token is the start of some word in `words`. */
const allTokensStartAWord = (tokens: string[], words: string[]) => tokens.every((token) => words.some((word) => word.startsWith(token)));

/**
 * The names a plan answers to: its full name, with or without the provider in front,
 * and any ending of two or more words ("Copilot Pro" for "GitHub Copilot Pro").
 */
function planAliases(plan: SearchPlan): string[][] {
  const name = searchWords(plan.planName);
  const aliases = [name, [...searchWords(plan.providerName), ...name]];
  for (let start = 1; name.length - start >= 2; start += 1) aliases.push(name.slice(start));
  return aliases;
}

/**
 * The names a harness answers to: its full name, the part outside brackets, the part
 * inside brackets ("Cursor" for "Grok Build (formerly Cursor)") and its id.
 */
function harnessAliases(harness: SearchHarness): string[][] {
  const [outside = '', inside = ''] = harness.name.split('(');
  return [
    searchWords(harness.name),
    searchWords(outside),
    searchWords(inside.replace(/^\s*formerly\s+/i, '')),
    searchWords(harness.id.replace(/-/g, ' ')),
  ].filter((alias) => alias.length > 0);
}

interface Named<T> {
  item: T;
  alias: string[];
}

/**
 * Picks out the candidates named in the query and returns the words left over.
 * A longer name wins over a shorter one that overlaps it, so "claude code" is the
 * harness and not a plan plus a stray word.
 */
function extractNames<T>(words: string[], candidates: Named<T>[]): { found: T[]; rest: string[] } {
  const hits = candidates
    .map(({ item, alias }) => ({ item, start: findPhrase(words, alias), length: alias.length }))
    .filter((hit) => hit.start !== -1)
    .sort((a, b) => b.length - a.length);

  const accepted: typeof hits = [];
  for (const hit of hits) {
    const overlapsLonger = accepted.some(
      (other) => other.length > hit.length && hit.start < other.start + other.length && other.start < hit.start + hit.length,
    );
    if (!overlapsLonger) accepted.push(hit);
  }

  const covered = new Set<number>();
  for (const hit of accepted) for (let i = hit.start; i < hit.start + hit.length; i += 1) covered.add(i);
  return { found: [...new Set(accepted.map((hit) => hit.item))], rest: words.filter((_, i) => !covered.has(i)) };
}

export function searchMatrix(query: string, index: SearchIndex): SearchResult {
  const words = searchWords(query);
  if (words.length === 0) return { mode: 'all', keys: new Set() };

  const textWords = (key: string) => searchWords(index.text(key));
  const collect = (keep: (plan: SearchPlan, harness: SearchHarness, key: string) => boolean) => {
    const keys = new Set<string>();
    for (const plan of index.plans) {
      for (const harness of index.harnesses) {
        const key = cellKey(plan, harness);
        if (keep(plan, harness, key)) keys.add(key);
      }
    }
    return keys;
  };

  // 1. Plans and harnesses named outright: "claude pro", "chatgpt plus codex", "pi".
  const plans = extractNames(
    words,
    index.plans.flatMap((plan) => planAliases(plan).map((alias) => ({ item: plan, alias }))),
  );
  const harnesses = extractNames(
    plans.rest,
    index.harnesses.flatMap((harness) => harnessAliases(harness).map((alias) => ({ item: harness, alias }))),
  );
  if (plans.found.length > 0 || harnesses.found.length > 0) {
    const leftover = harnesses.rest;
    const keys = collect(
      (plan, harness, key) =>
        (plans.found.length === 0 || plans.found.includes(plan)) &&
        (harnesses.found.length === 0 || harnesses.found.includes(harness)) &&
        // Extra words narrow within the named plan or harness: "claude pro allowed".
        (leftover.length === 0 || allTokensStartAWord(leftover, textWords(key))),
    );
    if (keys.size > 0) return { mode: 'names', keys };
  }

  // 2. Words that start a provider, plan or harness name: "claude", "ultra", "copil".
  const nameKeys = collect((plan, harness) =>
    allTokensStartAWord(words, [
      ...searchWords(plan.providerName),
      ...searchWords(plan.providerId),
      ...searchWords(plan.planName),
      ...searchWords(plan.planId),
      ...searchWords(harness.name),
      ...searchWords(harness.id),
    ]),
  );
  if (nameKeys.size > 0) return { mode: 'names', keys: nameKeys };

  // 3. Anything else is looked up in the rules themselves: "oauth", "prohibited", a source domain.
  return { mode: 'text', keys: collect((_plan, _harness, key) => allTokensStartAWord(words, textWords(key))) };
}
