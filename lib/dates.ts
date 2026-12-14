/** Date helpers. All dates in the data are ISO `YYYY-MM-DD` strings, compared in UTC. */

export const STALE_AFTER_DAYS = 30;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toUtcMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

/** Whole days from `fromIso` to `toIso` (negative if `toIso` is earlier). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtcMs(toIso) - toUtcMs(fromIso)) / 86_400_000);
}

/** A rule is stale once its `last_verified` date is more than 30 days before today. */
export function isStale(lastVerifiedIso: string | undefined, todayIso: string, maxAgeDays = STALE_AFTER_DAYS): boolean {
  if (!lastVerifiedIso) return false;
  return daysBetween(lastVerifiedIso, todayIso) > maxAgeDays;
}

/** True when `iso` is strictly before today. */
export function isPast(iso: string | undefined, todayIso: string): boolean {
  if (!iso) return false;
  return daysBetween(iso, todayIso) > 0;
}

/** Locale-independent formatting, so server and client render identical text: `9 Dec 2026`. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  const monthName = MONTHS[Number(month) - 1];
  if (!year || !monthName || !day) return iso;
  return `${Number(day)} ${monthName} ${year}`;
}

/** The narrow form for matrix cells: the year is dropped while it matches today's, so `9 Dec`, then `9 Dec 2026` from January. */
export function formatDateCompact(iso: string, todayIso: string): string {
  const full = formatDate(iso);
  const year = iso.split('-')[0];
  return year && full !== iso && todayIso.startsWith(`${year}-`) ? full.slice(0, -(year.length + 1)) : full;
}
