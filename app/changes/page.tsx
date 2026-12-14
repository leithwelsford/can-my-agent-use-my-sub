import type { Metadata } from 'next';
import { link, muted } from '@/components/ui';
import { changeAnchors } from '@/lib/changes';
import { getHarness, getProvider, loadSite } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { pageMetadata } from '@/lib/metadata';
import { harnessPath, ogImagePath, planPath, providerPath } from '@/lib/routes';

const TITLE = 'Rule changes';
const DESCRIPTION = 'Every change to which AI subscriptions can be used in which agent harnesses, newest first, each with its source.';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/changes/',
  image: ogImagePath.site(),
  imageAlt: TITLE,
});

const chip = 'rounded-full border border-zinc-300 px-2 py-0.5 text-xs dark:border-zinc-700';

export default function ChangesPage() {
  const { data } = loadSite();
  const anchors = changeAnchors(data.changes);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{TITLE}</h1>
        <p className="mt-2">
          {DESCRIPTION}{' '}
          <a className={link} href="/rss.xml">
            Subscribe by RSS
          </a>
          .
        </p>
      </div>

      {data.changes.length === 0 ? (
        <p className={muted}>No changes recorded yet.</p>
      ) : (
        <ol className="space-y-6">
          {data.changes.map((change, index) => {
            const provider = getProvider(change.provider);
            return (
              <li key={anchors[index]} id={anchors[index]} className="scroll-mt-4 border-l-4 border-zinc-300 pl-4 dark:border-zinc-700">
                <time className={`text-sm ${muted}`} dateTime={change.date}>
                  {formatDate(change.date)}
                </time>
                <h2 className="text-lg font-semibold">
                  <a className="hover:underline" href={`#${anchors[index]}`}>
                    {change.title}
                  </a>
                </h2>
                <p className="mt-1">{change.summary}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  {provider ? (
                    <a className={`${chip} hover:border-zinc-500`} href={providerPath(provider.id)}>
                      {provider.name}
                    </a>
                  ) : (
                    <span className={chip}>{change.provider}</span>
                  )}
                  {change.plans.map((planId) => {
                    const plan = provider?.plans.find((candidate) => candidate.id === planId);
                    return plan && provider ? (
                      <a key={planId} className={`${chip} hover:border-zinc-500`} href={planPath(provider.id, plan.id)}>
                        {plan.name}
                      </a>
                    ) : (
                      <span key={planId} className={chip}>
                        {planId}
                      </span>
                    );
                  })}
                  {change.harnesses.map((harnessId) => {
                    const harness = getHarness(harnessId);
                    return harness ? (
                      <a key={harnessId} className={`${chip} hover:border-zinc-500`} href={harnessPath(harness.id)}>
                        {harness.name}
                      </a>
                    ) : (
                      <span key={harnessId} className={chip}>
                        {harnessId}
                      </span>
                    );
                  })}
                  <a className={link} href={change.source_url} target="_blank" rel="noopener noreferrer">
                    Source
                  </a>
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
