import { formatDate, isPast, isStale } from '@/lib/dates';
import type { Rule } from '@/lib/data/schema';
import { cellPath } from '@/lib/routes';
import { verificationText } from '@/lib/status';
import { StaleBadge, StatusBadge } from './StatusBadge';
import { focusRing, muted } from './ui';

export interface RuleListItem {
  /** What this row is about: a harness name on a plan page, a plan name on a harness page. */
  label: string;
  sublabel?: string;
  rule: Rule;
}

/** A list of cells, each linking to its own page. */
export function RuleList({ items, today }: { items: RuleListItem[]; today: string }) {
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {items.map(({ label, sublabel, rule }) => {
        const stale = isStale(rule.last_verified, today);
        return (
          <li key={`${rule.provider}/${rule.plan}/${rule.harness}`}>
            <a
              href={cellPath(rule.provider, rule.plan, rule.harness)}
              className={`block px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900 ${focusRing}`}
            >
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="font-semibold">
                  {label}
                  {sublabel ? <span className={`ml-2 text-sm font-normal ${muted}`}>{sublabel}</span> : null}
                </span>
                <StatusBadge status={rule.status} />
              </span>
              {rule.summary ? <span className="mt-1 block text-sm">{rule.summary}</span> : null}
              <span className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${muted}`}>
                {rule.status === 'pilot' && rule.pilot_ends ? (
                  <span>
                    Pilot {isPast(rule.pilot_ends, today) ? 'ended' : 'ends'} {formatDate(rule.pilot_ends)} ·
                  </span>
                ) : null}
                <span>{verificationText(rule)}</span>
                {stale ? <StaleBadge /> : null}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
