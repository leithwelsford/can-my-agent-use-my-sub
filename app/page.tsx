import Link from 'next/link';
import { MatrixExplorer } from '@/components/MatrixExplorer';
import { SponsorGrid } from '@/components/SponsorGrid';
import { StatusBadge } from '@/components/StatusBadge';
import { link, muted } from '@/components/ui';
import { loadSite, STATUSES } from '@/lib/data';
import { changeAnchors } from '@/lib/changes';
import { formatDate } from '@/lib/dates';
import { buildMatrixData } from '@/lib/matrix';
import { SITE_TITLE } from '@/lib/site';
import { STATUS_META } from '@/lib/status';

export default function HomePage() {
  const { data, today } = loadSite();
  const matrix = buildMatrixData(data, today);
  const anchors = changeAnchors(data.changes);
  const latestChanges = data.changes.slice(0, 3);

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{SITE_TITLE}</h1>
          <p className="mt-1 max-w-4xl">
            Find your plan and your agent harness. Every cell links to the provider&apos;s own words; no source means <em>unknown</em>.
          </p>
        </div>

        <details className="max-w-3xl text-sm">
          <summary className="cursor-pointer font-semibold">What the statuses mean</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-2">
            {STATUSES.map((status) => (
              <div key={status} className="contents">
                <dt>
                  <StatusBadge status={status} />
                </dt>
                <dd>{STATUS_META[status].description}</dd>
              </div>
            ))}
          </dl>
        </details>

        <MatrixExplorer data={matrix} />
      </div>

      <SponsorGrid hideWhenEmpty />

      <section aria-labelledby="latest-changes-heading">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="latest-changes-heading" className="text-lg font-semibold">
            Latest rule changes
          </h2>
          <p className="text-sm">
            <Link className={link} href="/changes/" prefetch={false}>
              All changes
            </Link>{' '}
            ·{' '}
            <a className={link} href="/rss.xml">
              RSS
            </a>
          </p>
        </div>
        {latestChanges.length > 0 ? (
          <ul className="mt-3 space-y-3">
            {latestChanges.map((change, index) => (
              <li key={anchors[index]}>
                <a className={`font-semibold ${link}`} href={`/changes/#${anchors[index]}`}>
                  {change.title}
                </a>{' '}
                <time className={`text-sm ${muted}`} dateTime={change.date}>
                  {formatDate(change.date)}
                </time>
                <p className="text-sm">{change.summary}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`mt-3 ${muted}`}>No changes recorded yet.</p>
        )}
      </section>
    </div>
  );
}
