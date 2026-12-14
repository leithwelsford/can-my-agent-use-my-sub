import { formatDate, isPast, isStale } from '@/lib/dates';
import type { MatrixCell } from '@/lib/matrix';
import { SIGN_IN_LABELS, STATUS_META } from '@/lib/status';
import { StaleBadge, StatusBadge } from './StatusBadge';
import { buttonPrimary, link, muted } from './ui';

function sourceLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return url;
  }
}

/**
 * The full detail of one cell: status, sign-in method, the rule in one sentence,
 * sources with quotes, last verified date, ban risk notes and the how-to.
 * Used by the drawer on the matrix and by the cell's own page.
 */
export function CellDetail({ cell, today, reportHref }: { cell: MatrixCell; today: string; reportHref: string }) {
  const meta = STATUS_META[cell.status];
  const stale = isStale(cell.last_verified, today);
  const pilotEnded = cell.status === 'pilot' && isPast(cell.pilot_ends, today);
  const isUnknown = cell.status === 'unknown';
  // The two kinds of unknown: a rule file means someone checked; no file means nobody has yet.
  const unknownHeadline = cell.researched ? 'No official statement found.' : 'Not yet researched.';

  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusBadge status={cell.status} size="lg" />
        <p className={muted}>{isUnknown ? unknownHeadline : meta.description}</p>
      </div>

      {isUnknown ? (
        <div className="rounded-md border border-zinc-300 px-3 py-3 dark:border-zinc-600" data-testid="unknown-callout">
          <p>
            {cell.researched ? (
              <>
                <strong>No official statement found</strong>
                {cell.last_verified ? (
                  <>
                    , checked <time dateTime={cell.last_verified}>{formatDate(cell.last_verified)}</time>
                  </>
                ) : null}
                . The provider and the harness were checked and neither says whether this is allowed.
              </>
            ) : (
              <>
                <strong>Not yet researched.</strong> Nobody has checked this combination yet.
              </>
            )}{' '}
            Nothing here is filled in from memory, so it stays unknown until there is an official source.
          </p>
          <p className="mt-3">
            <a className={buttonPrimary} href={reportHref}>
              Know the answer? Report it with a link
            </a>
          </p>
        </div>
      ) : null}

      {cell.status === 'pilot' && cell.pilot_ends ? (
        <p className="rounded-md bg-sky-50 px-3 py-2 text-sky-950 dark:bg-sky-950 dark:text-sky-100">
          {pilotEnded ? (
            <>
              <strong>This pilot ended on {formatDate(cell.pilot_ends)}.</strong> This cell needs re-checking.
            </>
          ) : (
            <>
              Pilot ends <strong>{formatDate(cell.pilot_ends)}</strong>.
            </>
          )}
        </p>
      ) : null}

      {stale ? (
        <p className="rounded-md bg-yellow-100 px-3 py-2 text-yellow-950 dark:bg-yellow-900 dark:text-yellow-50">
          <strong>Stale:</strong> last verified more than 30 days ago. The rule may have changed; check the source.
        </p>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3">
        <dt className="font-semibold">Rule</dt>
        <dd>{cell.summary || (cell.researched ? 'No official statement found.' : 'Not yet researched.')}</dd>

        <dt className="font-semibold">Sign-in</dt>
        <dd>{cell.status === 'unknown' && cell.sign_in_method === 'none' ? 'Unknown' : SIGN_IN_LABELS[cell.sign_in_method]}</dd>

        <dt className="font-semibold">{isUnknown ? 'Checked' : 'Verified'}</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {cell.last_verified ? (
            <>
              <time dateTime={cell.last_verified}>{formatDate(cell.last_verified)}</time>
              {stale ? <StaleBadge /> : null}
            </>
          ) : (
            'Not yet'
          )}
        </dd>
      </dl>

      {cell.how_to ? (
        <section>
          <h3 className="font-semibold">How to</h3>
          <p className="mt-1 whitespace-pre-line">{cell.how_to}</p>
        </section>
      ) : null}

      {cell.ban_risk_notes ? (
        <section className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-red-950 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
          <h3 className="font-semibold">Ban risk</h3>
          <p className="mt-1 whitespace-pre-line">{cell.ban_risk_notes}</p>
        </section>
      ) : null}

      {/* An unknown cell with no sources is already explained by the callout above. */}
      {isUnknown && cell.sources.length === 0 ? null : (
        <section>
          <h3 className="font-semibold">{cell.sources.length === 1 ? 'Source' : 'Sources'}</h3>
          {cell.sources.length > 0 ? (
            <ul className="mt-2 space-y-3">
              {cell.sources.map((source) => (
                <li key={`${source.url}|${source.quote}`}>
                  <blockquote className="border-l-4 border-zinc-300 pl-3 italic dark:border-zinc-600">{source.quote}</blockquote>
                  <p className="mt-1 pl-4">
                    <a className={`${link} break-all`} href={source.url} target="_blank" rel="noopener noreferrer">
                      {sourceLabel(source.url)}
                    </a>{' '}
                    <span className={muted}>
                      (retrieved <time dateTime={source.retrieved}>{formatDate(source.retrieved)}</time>)
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-1 ${muted}`}>
              {cell.researched ? 'None: no official statement was found.' : 'None yet.'}{' '}
              <a className={link} href={reportHref}>
                Send a link to an official source.
              </a>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
