import { STATUSES, type Rule, type Status } from './data/schema';
import { STATUS_META } from './status';

export type StatusCounts = Record<Status, number>;

export function countStatuses(rules: Pick<Rule, 'status'>[]): StatusCounts {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as StatusCounts;
  for (const rule of rules) counts[rule.status] += 1;
  return counts;
}

/** e.g. "2 allowed, 1 pilot, 3 unknown" (statuses with a zero count are left out). */
export function describeCounts(counts: StatusCounts): string {
  return STATUSES.filter((status) => counts[status] > 0)
    .map((status) => `${counts[status]} ${STATUS_META[status].label.toLowerCase().replace('api', 'API')}`)
    .join(', ');
}
