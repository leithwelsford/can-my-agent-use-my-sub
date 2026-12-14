'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import { buildIssueUrl, buildMailtoUrl, type ReportInput } from '@/lib/report';
import { buttonPrimary, buttonSecondary, input, muted } from './ui';

interface Props {
  repo: string;
  /** Leave out to offer GitHub only. */
  email?: string;
  providers: { id: string; name: string; plans: { id: string; name: string }[] }[];
  harnesses: { id: string; name: string }[];
}

const subscribeToNothing = () => () => {};

/**
 * Collects a cell, a link and a note, then opens a prefilled GitHub issue (or an
 * email, when a contact address is set). Nothing is sent anywhere by this page itself and nothing auto-publishes.
 */
export function ReportForm({ repo, email, providers, harnesses }: Props) {
  // `/report/?cell=provider/plan/harness` preselects the cell.
  const search = useSyncExternalStore(
    subscribeToNothing,
    () => window.location.search,
    () => '',
  );
  const [prefillProvider, prefillPlan, prefillHarness] = (new URLSearchParams(search).get('cell') ?? '').split('/');
  const prefilledPlan =
    prefillProvider && prefillPlan && providers.some((p) => p.id === prefillProvider && p.plans.some((plan) => plan.id === prefillPlan))
      ? `${prefillProvider}/${prefillPlan}`
      : '';
  const prefilledHarness = prefillHarness && harnesses.some((harness) => harness.id === prefillHarness) ? prefillHarness : '';

  const [planChoice, setPlanChoice] = useState<string | null>(null);
  const [harnessChoice, setHarnessChoice] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [linkValue, setLinkValue] = useState('');
  const [note, setNote] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const planValue = planChoice ?? prefilledPlan;
  const harnessValue = harnessChoice ?? prefilledHarness;

  const describeCell = (): string => {
    const [providerId, planId] = planValue.split('/');
    const provider = providers.find((candidate) => candidate.id === providerId);
    const plan = provider?.plans.find((candidate) => candidate.id === planId);
    const harness = harnesses.find((candidate) => candidate.id === harnessValue);
    const parts = [
      plan && provider ? `${plan.name} (${provider.name})` : 'plan not listed',
      harness ? harness.name : 'harness not listed',
    ];
    const id = plan && provider && harness ? ` [${provider.id}/${plan.id}/${harness.id}]` : '';
    return `${parts.join(' in ')}${id}${other.trim() ? ` — ${other.trim()}` : ''}`;
  };

  const report = (): ReportInput => ({ cell: describeCell(), link: linkValue, note });
  const isValid = () => formRef.current?.reportValidity() ?? false;

  return (
    <form
      ref={formRef}
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid()) window.open(buildIssueUrl(repo, report()), '_blank', 'noopener');
      }}
    >
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Which cell?</legend>
        <div>
          <label htmlFor="report-plan" className="block text-sm font-semibold">
            Plan
          </label>
          <select id="report-plan" className={`mt-1 ${input}`} value={planValue} onChange={(event) => setPlanChoice(event.target.value)}>
            <option value="">Not listed / not sure</option>
            {providers.map((provider) => (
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
        <div>
          <label htmlFor="report-harness" className="block text-sm font-semibold">
            Harness
          </label>
          <select id="report-harness" className={`mt-1 ${input}`} value={harnessValue} onChange={(event) => setHarnessChoice(event.target.value)}>
            <option value="">Not listed / not sure</option>
            {harnesses.map((harness) => (
              <option key={harness.id} value={harness.id}>
                {harness.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="report-other" className="block text-sm font-semibold">
            Not in the lists? Name the plan or harness <span className={`font-normal ${muted}`}>(optional)</span>
          </label>
          <input id="report-other" type="text" className={`mt-1 ${input}`} value={other} onChange={(event) => setOther(event.target.value)} />
        </div>
      </fieldset>

      <div>
        <label htmlFor="report-link" className="block font-semibold">
          Link to the source
        </label>
        <p id="report-link-hint" className={`text-sm ${muted}`}>
          The provider&apos;s own page is best: terms, help article, pricing page or an official announcement.
        </p>
        <input
          id="report-link"
          type="url"
          required
          inputMode="url"
          placeholder="https://"
          aria-describedby="report-link-hint"
          className={`mt-1 ${input}`}
          value={linkValue}
          onChange={(event) => setLinkValue(event.target.value)}
        />
      </div>

      <div>
        <label htmlFor="report-note" className="block font-semibold">
          What changed?
        </label>
        <textarea
          id="report-note"
          required
          rows={5}
          className={`mt-1 ${input}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={buttonPrimary}>
          Open a GitHub issue
        </button>
        {email ? (
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => {
              if (isValid()) window.location.href = buildMailtoUrl(email, report());
            }}
          >
            Send by email instead
          </button>
        ) : null}
      </div>
      <p className={`text-sm ${muted}`}>
        {email
          ? 'Both buttons open a prefilled draft that you send yourself: a public issue on GitHub (needs a GitHub account) or an email in your mail app.'
          : 'The button opens a prefilled draft that you send yourself: a public issue on GitHub (needs a GitHub account).'}{' '}
        This page stores nothing, and nothing is published until the source has been checked.
      </p>
    </form>
  );
}
