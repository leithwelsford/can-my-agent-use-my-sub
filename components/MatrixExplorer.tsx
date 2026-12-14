'use client';

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formatUsd } from '@/lib/cost';
import { formatDate, formatDateCompact, isPast, isStale, toIsoDate } from '@/lib/dates';
import { matrixKey, UNKNOWN_CELL, type MatrixCell, type MatrixData } from '@/lib/matrix';
import { cellPath, harnessPath, planPath, reportPath } from '@/lib/routes';
import { searchMatrix } from '@/lib/search';
import { cellClassName, cellLabel, pilotEnded, SIGN_IN_LABELS, STATUS_META, verificationText, worksWithoutExtraCost } from '@/lib/status';
import { CellDetail } from './CellDetail';
import { CopyLinkButton } from './CopyLinkButton';
import { StaleBadge, StatusBadge } from './StatusBadge';
import { buttonSecondary, focusRing, input, link, muted } from './ui';

const HASH_PREFIX = '#cell=';

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
const subscribeToNothing = () => () => {};

interface Row {
  provider: MatrixData['providers'][number];
  plan: MatrixData['providers'][number]['plans'][number];
}

function toggle(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap ${focusRing} ${
        pressed
          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
          : 'border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  );
}

export function MatrixExplorer({ data }: { data: MatrixData }) {
  const [providerFilter, setProviderFilter] = useState<ReadonlySet<string>>(new Set());
  const [harnessFilter, setHarnessFilter] = useState<ReadonlySet<string>>(new Set());
  const [noExtraCost, setNoExtraCost] = useState(false);
  const [query, setQuery] = useState('');
  const [pickedPlan, setPickedPlan] = useState('');
  // The provider and harness chips stay folded away until asked for, so the table starts higher on the page.
  const [showChips, setShowChips] = useState(false);

  // Stale badges use the build date in the static HTML, then the visitor's own date.
  const today = useSyncExternalStore(
    subscribeToNothing,
    () => toIsoDate(new Date()),
    () => data.today,
  );

  // The open cell lives in the URL hash, so Back closes the drawer and the URL can be shared.
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => '',
  );
  const openedHere = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const allRows = useMemo<Row[]>(
    () => data.providers.flatMap((provider) => provider.plans.map((plan) => ({ provider, plan }))),
    [data],
  );

  const getCell = (providerId: string, planId: string, harnessId: string): MatrixCell =>
    data.cells[matrixKey(providerId, planId, harnessId)] ?? UNKNOWN_CELL;

  /** Lower-cased searchable text for every cell: names, status, rule, notes, sources. */
  const haystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const { provider, plan } of allRows) {
      for (const harness of data.harnesses) {
        const key = matrixKey(provider.id, plan.id, harness.id);
        const cell = data.cells[key] ?? UNKNOWN_CELL;
        map.set(
          key,
          [
            provider.name,
            provider.id,
            plan.name,
            plan.id,
            harness.name,
            harness.id,
            harness.open_source ? 'open source' : 'closed source',
            cell.status,
            STATUS_META[cell.status].label,
            cellLabel(cell),
            verificationText(cell),
            SIGN_IN_LABELS[cell.sign_in_method],
            cell.summary,
            cell.how_to,
            cell.ban_risk_notes,
            cell.pilot_ends,
            ...cell.sources.flatMap((source) => [source.url, source.quote]),
          ]
            .filter(Boolean)
            .join(' \n ')
            .toLowerCase(),
        );
      }
    }
    return map;
  }, [allRows, data]);

  // Names first ("ChatGPT Plus Codex" is that plan in that harness); the rule text only when no name matches.
  const search = useMemo(
    () =>
      searchMatrix(query, {
        plans: allRows.map(({ provider, plan }) => ({ providerId: provider.id, providerName: provider.name, planId: plan.id, planName: plan.name })),
        harnesses: data.harnesses,
        text: (key) => haystacks.get(key) ?? '',
      }),
    [query, allRows, data.harnesses, haystacks],
  );
  const narrowing = search.mode !== 'all' || noExtraCost;

  const matches = (providerId: string, planId: string, harnessId: string): boolean => {
    const key = matrixKey(providerId, planId, harnessId);
    // A pilot past its end date does not count as working without extra cost.
    if (noExtraCost && !worksWithoutExtraCost(data.cells[key] ?? UNKNOWN_CELL, today)) return false;
    return search.mode === 'all' || search.keys.has(key);
  };

  const candidateRows = allRows.filter(
    ({ provider, plan }) =>
      (providerFilter.size === 0 || providerFilter.has(provider.id)) &&
      (pickedPlan === '' || pickedPlan === `${provider.id}/${plan.id}`),
  );
  const candidateCols = data.harnesses.filter((harness) => harnessFilter.size === 0 || harnessFilter.has(harness.id));
  const rows = narrowing
    ? candidateRows.filter(({ provider, plan }) => candidateCols.some((harness) => matches(provider.id, plan.id, harness.id)))
    : candidateRows;
  const cols = narrowing
    ? candidateCols.filter((harness) => candidateRows.some(({ provider, plan }) => matches(provider.id, plan.id, harness.id)))
    : candidateCols;

  // A search that names exactly one plan and one harness gets its answer spelled out above the table.
  const answer =
    search.mode === 'names' && search.keys.size === 1
      ? candidateRows
          .flatMap(({ provider, plan }) => candidateCols.map((harness) => ({ provider, plan, harness })))
          .find(({ provider, plan, harness }) => matches(provider.id, plan.id, harness.id))
      : undefined;

  const answerCell = answer ? getCell(answer.provider.id, answer.plan.id, answer.harness.id) : undefined;

  const chipCount = providerFilter.size + harnessFilter.size;
  // Chips that are switched on are never hidden, so an active filter is always visible.
  const chipsOpen = showChips || chipCount > 0;
  const filtersActive = narrowing || chipCount > 0 || pickedPlan !== '';
  const clearFilters = () => {
    setProviderFilter(new Set());
    setHarnessFilter(new Set());
    setNoExtraCost(false);
    setQuery('');
    setPickedPlan('');
  };

  /* ---------- Drawer ---------- */
  const openKey = hash.startsWith(HASH_PREFIX) ? decodeURIComponent(hash.slice(HASH_PREFIX.length)) : '';
  const [openProviderId, openPlanId, openHarnessId] = openKey.split('/');
  const openProvider = data.providers.find((provider) => provider.id === openProviderId);
  const openPlan = openProvider?.plans.find((plan) => plan.id === openPlanId);
  const openHarness = data.harnesses.find((harness) => harness.id === openHarnessId);
  const open = openProvider && openPlan && openHarness ? { provider: openProvider, plan: openPlan, harness: openHarness } : undefined;
  const isOpen = open !== undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
    if (!isOpen) openedHere.current = false;
  }, [isOpen]);

  const openCell = (event: React.MouseEvent, key: string) => {
    // Let modified clicks (new tab, etc.) follow the real link to the cell's own page.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openedHere.current = true;
    // A new history entry, so the browser's Back button closes the drawer.
    window.history.pushState(null, '', `${HASH_PREFIX}${key}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  const closeDrawer = () => {
    if (!window.location.hash.startsWith(HASH_PREFIX)) return;
    if (openedHere.current) {
      openedHere.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  };

  /**
   * Keyboard focus can land on a cell that sits under the sticky plan column or the sticky
   * header row (tabbing backwards does this). Scroll just far enough to bring it out.
   */
  const revealFocusedCell = (event: React.FocusEvent<HTMLDivElement>) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('a[data-cell]');
    if (!cell || !cell.matches(':focus-visible')) return;
    const region = event.currentTarget;
    const planColumn = cell.closest('tr')?.querySelector('th[scope="row"]')?.getBoundingClientRect();
    const headerRow = region.querySelector('thead th')?.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    const gap = 6;
    if (planColumn && box.left < planColumn.right + gap) region.scrollLeft -= planColumn.right + gap - box.left;
    if (headerRow && box.top < headerRow.bottom + gap) region.scrollTop -= headerRow.bottom + gap - box.top;
  };

  /** The short answer shown in a matrix cell; the two kinds of unknown read differently. */
  const matrixLabel = (cell: MatrixCell) => {
    if (pilotEnded(cell, today)) return 'Pilot ended';
    if (cell.status !== 'unknown') return STATUS_META[cell.status].label;
    if (!cell.researched) return 'Not yet researched';
    // Kept short so columns stay narrow; screen readers still get the whole phrase.
    return (
      <>
        No statement<span className="sr-only"> found</span>
      </>
    );
  };

  /** Cells that carry an answer are bold; "not supported" and both kinds of unknown stay plain so they recede. */
  const isQuiet = (cell: MatrixCell) => cell.status === 'not-supported' || cell.status === 'unknown' || pilotEnded(cell, today);

  /** Pilot end date and "last verified" for a cell. `compact` is the narrow form used inside the table. */
  const cellLines = (cell: MatrixCell, compact: boolean) => {
    const stale = isStale(cell.last_verified, today);
    return (
      <>
        {cell.status === 'pilot' && cell.pilot_ends ? (
          <span className="block text-[11px] leading-4">
            {isPast(cell.pilot_ends, today) ? 'on' : 'until'}{' '}
            {compact ? formatDateCompact(cell.pilot_ends, today) : formatDate(cell.pilot_ends)}
          </span>
        ) : null}
        <span className="flex flex-wrap items-center gap-1 text-[11px] leading-4">
          {!compact ? (
            <span>{verificationText(cell)}</span>
          ) : cell.last_verified ? (
            <span>
              {cell.status === 'unknown' ? (
                'checked '
              ) : (
                <>
                  <span aria-hidden="true">✓ </span>
                  <span className="sr-only">Verified </span>
                </>
              )}
              <time dateTime={cell.last_verified} title={formatDate(cell.last_verified)}>
                {formatDateCompact(cell.last_verified, today)}
              </time>
            </span>
          ) : null}
          {stale ? <StaleBadge /> : null}
        </span>
      </>
    );
  };

  const stickyHead = 'bg-zinc-50 dark:bg-zinc-900';
  const cellBorder = 'border-b border-zinc-200 dark:border-zinc-800';

  return (
    <section aria-label="Subscription and harness matrix">
      {/* ---------- Filters ---------- */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <label htmlFor="matrix-search" className="sr-only">
              Search plans, harnesses, rules and sources
            </label>
            <input
              id="matrix-search"
              type="search"
              className={input}
              placeholder="Try “ChatGPT Plus Codex” or “Claude Pro”"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="matrix-plan" className="sr-only">
              Pick your plan
            </label>
            <select id="matrix-plan" className={input} value={pickedPlan} onChange={(event) => setPickedPlan(event.target.value)}>
              <option value="">Pick your plan (all plans)</option>
              {data.providers.map((provider) => (
                <optgroup key={provider.id} label={provider.name}>
                  {provider.plans.map((plan) => (
                    <option key={plan.id} value={`${provider.id}/${plan.id}`}>
                      {plan.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className={`size-4 ${focusRing}`}
              checked={noExtraCost}
              onChange={(event) => setNoExtraCost(event.target.checked)}
            />
            <span>
              Works without extra cost <span className={muted}>(allowed or a running pilot)</span>
            </span>
          </label>
          <button
            type="button"
            className={`text-sm font-semibold disabled:cursor-default disabled:no-underline ${link}`}
            aria-expanded={chipsOpen}
            aria-controls="matrix-chips"
            onClick={() => setShowChips(!chipsOpen)}
            // Switched-on chips keep the panel open, so there is nothing to collapse until they are cleared.
            disabled={chipCount > 0}
          >
            Filter by provider or harness{chipCount > 0 ? ` (${chipCount} on)` : ''}
          </button>
          <p className={`ml-auto text-sm ${muted}`} aria-live="polite">
            {rows.length} of {allRows.length} plans, {cols.length} of {data.harnesses.length} harnesses
            {filtersActive ? (
              <>
                {' · '}
                <button type="button" className={link} onClick={clearFilters}>
                  Clear filters
                </button>
              </>
            ) : null}
          </p>
        </div>

        <div id="matrix-chips" hidden={!chipsOpen} className="space-y-2">
          <div role="group" aria-label="Filter by provider" className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <span className={`shrink-0 self-center text-sm font-semibold ${muted}`}>Providers</span>
            {data.providers.map((provider) => (
              <Chip
                key={provider.id}
                pressed={providerFilter.has(provider.id)}
                onClick={() => setProviderFilter(toggle(providerFilter, provider.id))}
              >
                {provider.name}
              </Chip>
            ))}
          </div>

          <div role="group" aria-label="Filter by harness" className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <span className={`shrink-0 self-center text-sm font-semibold ${muted}`}>Harnesses</span>
            {data.harnesses.map((harness) => (
              <Chip
                key={harness.id}
                pressed={harnessFilter.has(harness.id)}
                onClick={() => setHarnessFilter(toggle(harnessFilter, harness.id))}
              >
                {harness.name}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- Direct answer ---------- */}
      {answer && answerCell ? (
        <div className="mt-4 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700" data-testid="search-answer">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-lg font-semibold">
              {answer.plan.name} in {answer.harness.name}
            </span>
            {pilotEnded(answerCell, today) ? (
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_META.unknown.className}`}>Pilot ended</span>
            ) : answerCell.status === 'unknown' ? (
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_META.unknown.className}`}>{cellLabel(answerCell)}</span>
            ) : (
              <StatusBadge status={answerCell.status} />
            )}
          </p>
          {answerCell.summary ? <p className="mt-1">{answerCell.summary}</p> : null}
          <p className={`mt-1 text-sm ${muted}`}>
            {verificationText(answerCell)} ·{' '}
            <a
              className={link}
              href={cellPath(answer.provider.id, answer.plan.id, answer.harness.id)}
              onClick={(event) => openCell(event, matrixKey(answer.provider.id, answer.plan.id, answer.harness.id))}
            >
              Sources and details
            </a>
          </p>
        </div>
      ) : null}

      {/* ---------- Results ---------- */}
      {rows.length === 0 || cols.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700">
          Nothing matches those filters.{' '}
          <button type="button" className={link} onClick={clearFilters}>
            Clear filters
          </button>
        </p>
      ) : pickedPlan !== '' ? (
        /* Pick-your-plan view: one plan as a list, no sideways scrolling. */
        <div className="mt-4 space-y-6">
          {rows.map(({ provider, plan }) => (
            <div key={`${provider.id}/${plan.id}`}>
              <h2 className="text-lg font-semibold">
                <a className={link} href={planPath(provider.id, plan.id)}>
                  {plan.name}
                </a>{' '}
                <span className={`text-sm font-normal ${muted}`}>
                  {provider.name} · {formatUsd(plan.price_usd_month)}/mo
                </span>
              </h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {cols.map((harness) => {
                  const key = matrixKey(provider.id, plan.id, harness.id);
                  const cell = getCell(provider.id, plan.id, harness.id);
                  // Cards that do not match are left out, not faded: faded text was too faint to read.
                  if (narrowing && !matches(provider.id, plan.id, harness.id)) return null;
                  return (
                    <li key={harness.id}>
                      <a
                        href={cellPath(provider.id, plan.id, harness.id)}
                        onClick={(event) => openCell(event, key)}
                        data-cell={key}
                        className={`block h-full rounded-lg border border-zinc-200 p-3 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600 ${focusRing}`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{harness.name}</span>
                          {pilotEnded(cell, today) ? (
                            <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_META.unknown.className}`}>Pilot ended</span>
                          ) : (
                            <StatusBadge status={cell.status} />
                          )}
                        </span>
                        {cell.summary ? <span className="mt-1 block text-sm">{cell.summary}</span> : null}
                        <span className={`mt-1 block ${muted}`}>{cellLines(cell, false)}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        /* `relative` keeps the visually hidden labels inside the scroll box, so they cannot widen the page. */
        <div
          className="relative mt-4 max-h-[85dvh] scroll-pt-16 scroll-pl-32 overflow-auto overscroll-x-contain rounded-lg border border-zinc-200 sm:scroll-pl-44 dark:border-zinc-800"
          role="region"
          aria-label="Matrix table; scroll sideways for more harnesses"
          tabIndex={0}
          onFocus={revealFocusedCell}
        >
          <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">
              Rows are subscription plans grouped by provider. Columns are agent harnesses. Each cell shows whether the plan can be used in
              the harness and when that was last verified.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={`sticky top-0 left-0 z-30 w-32 min-w-32 px-3 py-2 text-left align-bottom sm:w-44 sm:min-w-44 ${stickyHead} ${cellBorder}`}>
                  Plan
                </th>
                {cols.map((harness) => (
                  <th key={harness.id} scope="col" className={`sticky top-0 z-20 px-1.5 py-2 text-left align-bottom ${stickyHead} ${cellBorder}`}>
                    {/* This fixed inner width sets the column width (the cells below add nothing to it); long names wrap. */}
                    <span className="block w-24 text-[13px] leading-4">
                      <a className={link} href={harnessPath(harness.id)}>
                        {harness.name}
                      </a>
                      <span className={`block text-[11px] leading-4 font-normal ${muted}`}>
                        {harness.open_source ? 'Open source' : 'Closed source'}
                      </span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.providers.map((provider) => {
                const providerRows = rows.filter((row) => row.provider.id === provider.id);
                if (providerRows.length === 0) return null;
                return (
                  <Fragment key={provider.id}>
                    <tr>
                      <th
                        scope="colgroup"
                        colSpan={cols.length + 1}
                        className={`bg-zinc-100 p-0 text-left text-xs font-semibold tracking-wide uppercase dark:bg-zinc-800 ${cellBorder}`}
                      >
                        <span className="sticky left-0 inline-block px-3 py-1.5">{provider.name}</span>
                      </th>
                    </tr>
                    {providerRows.map(({ plan }) => (
                      <tr key={plan.id}>
                        <th
                          scope="row"
                          className={`sticky left-0 z-10 w-32 min-w-32 bg-white px-3 py-2 text-left align-top font-semibold sm:w-44 sm:min-w-44 dark:bg-zinc-950 ${cellBorder}`}
                        >
                          <a className={link} href={planPath(provider.id, plan.id)}>
                            {plan.name}
                          </a>
                          <span className={`block text-xs font-normal ${muted}`}>{formatUsd(plan.price_usd_month)}/mo</span>
                        </th>
                        {cols.map((harness) => {
                          const key = matrixKey(provider.id, plan.id, harness.id);
                          const cell = getCell(provider.id, plan.id, harness.id);
                          // A cell that does not match the filter is left empty: nothing faint to read and nothing to tab through.
                          if (narrowing && !matches(provider.id, plan.id, harness.id)) {
                            return <td key={harness.id} className={`p-0.5 ${cellBorder}`} data-filtered-out="" />;
                          }
                          return (
                            <td key={harness.id} className={`p-0.5 align-top ${cellBorder}`}>
                              {/* `w-0 min-w-full`: the cell fills its column but never widens it, so the header alone sets the width. */}
                              <a
                                href={cellPath(provider.id, plan.id, harness.id)}
                                onClick={(event) => openCell(event, key)}
                                data-cell={key}
                                data-status={cell.status}
                                data-researched={cell.researched}
                                className={`block h-full min-h-11 w-0 min-w-full rounded px-1.5 py-1 hover:brightness-95 dark:hover:brightness-125 ${focusRing} ${cellClassName(cell, today)}`}
                              >
                                <span className="sr-only">
                                  {plan.name} in {harness.name}:{' '}
                                </span>
                                <span className={`block text-[13px] leading-4 ${isQuiet(cell) ? '' : 'font-semibold'}`}>{matrixLabel(cell)}</span>
                                {cellLines(cell, true)}
                              </a>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- Cell detail drawer ---------- */}
      <dialog
        ref={dialogRef}
        aria-labelledby="cell-drawer-title"
        onClose={closeDrawer}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/50 sm:inset-y-0 sm:right-0 sm:left-auto sm:h-dvh sm:max-h-none sm:w-[30rem] sm:rounded-none dark:bg-zinc-900 dark:text-zinc-100"
      >
        {open ? (
          <div className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={`text-sm ${muted}`}>{open.provider.name}</p>
                <h2 id="cell-drawer-title" className="text-xl leading-tight font-bold">
                  {open.plan.name} in {open.harness.name}
                </h2>
              </div>
              <button type="button" onClick={closeDrawer} className={`${buttonSecondary} px-3`} aria-label="Close details">
                Close
              </button>
            </div>
            <div className="mt-4">
              <CellDetail
                cell={getCell(open.provider.id, open.plan.id, open.harness.id)}
                today={today}
                reportHref={reportPath(open.provider.id, open.plan.id, open.harness.id)}
              />
            </div>
            <div className="mt-6 flex flex-wrap gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-700">
              <a className={buttonSecondary} href={cellPath(open.provider.id, open.plan.id, open.harness.id)} data-testid="cell-permalink">
                Open page
              </a>
              <CopyLinkButton path={cellPath(open.provider.id, open.plan.id, open.harness.id)} />
              <a className={buttonSecondary} href={reportPath(open.provider.id, open.plan.id, open.harness.id)}>
                Report a change
              </a>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
