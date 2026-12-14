import type { Status } from '@/lib/data/schema';
import { STATUS_META } from '@/lib/status';

export function StatusBadge({ status, size = 'sm' }: { status: Status; size?: 'sm' | 'lg' }) {
  const meta = STATUS_META[status];
  const sizeClass = size === 'lg' ? 'px-3 py-1 text-base' : 'px-2 py-0.5 text-xs';
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md font-semibold whitespace-nowrap ${sizeClass} ${meta.className}`}>
      {meta.label}
    </span>
  );
}

export function StaleBadge() {
  return (
    <span
      className="inline-flex items-center rounded bg-yellow-300 px-1 text-[10px] leading-4 font-bold tracking-wide text-yellow-950 uppercase"
      title="Last verified more than 30 days ago"
    >
      Stale
    </span>
  );
}
