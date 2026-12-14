import type { SignInMethod, Status } from './data/schema';
import { formatDate, isPast } from './dates';

export interface StatusMeta {
  label: string;
  /** One-line meaning, shown in the legend and on detail pages. */
  description: string;
  /** Counts for the "works without extra cost" filter. */
  noExtraCost: boolean;
  /** Tailwind classes for the tinted cell or badge (light and dark). */
  className: string;
  /** Solid colours for build-time OG images. */
  og: { background: string; text: string };
}

export const STATUS_META: Record<Status, StatusMeta> = {
  allowed: {
    label: 'Allowed',
    description: "The provider's published rules permit it with the subscription.",
    noExtraCost: true,
    className:
      'ring-1 ring-inset bg-emerald-100 text-emerald-950 ring-emerald-700/25 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-400/30',
    og: { background: '#059669', text: '#ffffff' },
  },
  pilot: {
    label: 'Pilot',
    description: 'Allowed for a limited time; check the end date.',
    noExtraCost: true,
    className: 'ring-1 ring-inset bg-sky-100 text-sky-950 ring-sky-700/25 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-400/30',
    og: { background: '#0284c7', text: '#ffffff' },
  },
  'extra-usage': {
    label: 'Extra usage',
    description: 'Works, but bills extra usage rather than the plan limits.',
    noExtraCost: false,
    className:
      'ring-1 ring-inset bg-amber-100 text-amber-950 ring-amber-700/25 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-400/30',
    og: { background: '#d97706', text: '#ffffff' },
  },
  grey: {
    label: 'Grey area',
    description: 'No official statement either way; it may work, but it is risky.',
    noExtraCost: false,
    className: 'ring-1 ring-inset bg-zinc-200 text-zinc-950 ring-zinc-700/25 dark:bg-zinc-700 dark:text-zinc-50 dark:ring-zinc-300/30',
    og: { background: '#52525b', text: '#ffffff' },
  },
  prohibited: {
    label: 'Prohibited',
    description: "Explicitly banned by the provider's terms.",
    noExtraCost: false,
    className: 'ring-1 ring-inset bg-red-100 text-red-950 ring-red-700/25 dark:bg-red-950 dark:text-red-100 dark:ring-red-400/30',
    og: { background: '#dc2626', text: '#ffffff' },
  },
  'api-only': {
    label: 'API key only',
    description: 'The harness needs an API key; the subscription does not apply.',
    noExtraCost: false,
    className:
      'ring-1 ring-inset bg-violet-100 text-violet-950 ring-violet-700/25 dark:bg-violet-950 dark:text-violet-100 dark:ring-violet-400/30',
    og: { background: '#7c3aed', text: '#ffffff' },
  },
  'not-supported': {
    label: 'Not supported',
    description: "The harness cannot sign in with this provider's plan at all.",
    noExtraCost: false,
    // Deliberately quiet, so cells that could never work recede in the matrix.
    className: 'bg-zinc-50 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400',
    og: { background: '#334155', text: '#f1f5f9' },
  },
  unknown: {
    label: 'Unknown',
    description: 'Either checked with no official statement found, or not yet researched. Never filled from memory.',
    noExtraCost: false,
    className:
      'border border-dashed border-zinc-400 bg-transparent text-zinc-600 dark:border-zinc-600 dark:text-zinc-400',
    og: { background: '#27272a', text: '#d4d4d8' },
  },
};

export const SIGN_IN_LABELS: Record<SignInMethod, string> = {
  oauth: 'OAuth sign-in',
  'api-key': 'API key',
  'cli-login-reuse': 'Reuses a CLI login',
  'official-sdk': 'Official SDK',
  none: 'None',
};

interface UnknownAware {
  status: Status;
  researched: boolean;
  last_verified?: string;
}

/**
 * The short answer for a cell. The two kinds of unknown read differently: a rule
 * file with status `unknown` was checked and nothing official was found; no rule
 * file at all means nobody has looked yet.
 */
export function cellLabel(cell: UnknownAware): string {
  if (cell.status !== 'unknown') return STATUS_META[cell.status].label;
  return cell.researched ? 'No official statement found' : 'Not yet researched';
}

/** One line on how current a cell is, e.g. "Verified 9 Dec 2026". */
export function verificationText(cell: UnknownAware): string {
  if (cell.status === 'unknown') {
    if (!cell.researched) return 'Not yet researched';
    return cell.last_verified ? `No official statement found, checked ${formatDate(cell.last_verified)}` : 'No official statement found';
  }
  return cell.last_verified ? `Verified ${formatDate(cell.last_verified)}` : 'Not verified';
}

/**
 * Tailwind classes for a cell. An `unknown` rule file (someone checked, nothing found) is
 * plain muted text with no box, so it never outweighs a real answer; a cell with no file
 * (nobody has looked) keeps the dashed outline.
 */
export function cellClassName(cell: UnknownAware & PilotAware, today?: string): string {
  if (cell.status === 'unknown' && cell.researched) {
    return 'bg-transparent text-zinc-600 dark:text-zinc-400';
  }
  // A pilot past its end date no longer reads as a live answer until someone re-checks it.
  if (today && pilotEnded(cell, today)) return STATUS_META.unknown.className;
  return STATUS_META[cell.status].className;
}

interface PilotAware {
  status: Status;
  pilot_ends?: string;
}

/** A pilot whose published end date has passed. The cell needs re-checking before it counts as usable. */
export function pilotEnded(cell: PilotAware, today: string): boolean {
  return cell.status === 'pilot' && isPast(cell.pilot_ends, today);
}

/** Whether a cell counts for the "works without extra cost" filter today: allowed, or a pilot that is still running. */
export function worksWithoutExtraCost(cell: PilotAware, today: string): boolean {
  return STATUS_META[cell.status].noExtraCost && !pilotEnded(cell, today);
}
