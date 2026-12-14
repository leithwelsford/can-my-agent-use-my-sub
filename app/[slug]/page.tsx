import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { RuleList } from '@/components/RuleList';
import { link, muted } from '@/components/ui';
import { formatUsd } from '@/lib/cost';
import { getHarness, getProvider, getRule, loadSite, type Harness, type Provider } from '@/lib/data';
import { pageMetadata } from '@/lib/metadata';
import { harnessPath, ogImagePath, planPath, providerPath } from '@/lib/routes';
import { SIGN_IN_LABELS } from '@/lib/status';
import { countStatuses, describeCounts } from '@/lib/summary';

// `/{harness}` and `/{provider}` share this segment; validation guarantees their ids never collide.
export const dynamicParams = false;

export function generateStaticParams() {
  const { data } = loadSite();
  return [...data.harnesses.map((harness) => ({ slug: harness.id })), ...data.providers.map((provider) => ({ slug: provider.id }))];
}

type Props = { params: Promise<{ slug: string }> };

const harnessRules = (harness: Harness) =>
  loadSite().data.providers.flatMap((provider) => provider.plans.map((plan) => getRule(provider.id, plan.id, harness.id)));

const providerRules = (provider: Provider) =>
  provider.plans.flatMap((plan) => loadSite().data.harnesses.map((harness) => getRule(provider.id, plan.id, harness.id)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const harness = getHarness(slug);
  if (harness) {
    const counts = describeCounts(countStatuses(harnessRules(harness)));
    return pageMetadata({
      title: `${harness.name}: which AI subscriptions work in it?`,
      description: `Which AI subscription plans can be used in ${harness.name}, how to sign in and the ban risk, with sources. Currently: ${counts}.`,
      path: harnessPath(harness.id),
      image: ogImagePath.harness(harness.id),
      imageAlt: `Subscription support in ${harness.name}: ${counts}`,
    });
  }
  const provider = getProvider(slug);
  if (provider) {
    const counts = describeCounts(countStatuses(providerRules(provider)));
    return pageMetadata({
      title: `${provider.name} subscriptions in agent harnesses`,
      description: `Where ${provider.name} subscription plans can be used in third-party agent harnesses, with sources. Currently: ${counts}.`,
      path: providerPath(provider.id),
      image: ogImagePath.provider(provider.id),
      imageAlt: `${provider.name} subscriptions in agent harnesses: ${counts}`,
    });
  }
  return {};
}

function HarnessPage({ harness }: { harness: Harness }) {
  const { data, today } = loadSite();
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Matrix', href: '/' }, { label: harness.name }]} />
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{harness.name}: which AI subscriptions work in it?</h1>
        <p className={`mt-2 ${muted}`}>{describeCounts(countStatuses(harnessRules(harness)))}</p>
      </div>

      <dl className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="font-semibold">Website</dt>
        <dd>
          <a className={`${link} break-all`} href={harness.url} target="_blank" rel="noopener noreferrer">
            {harness.url}
          </a>
        </dd>
        <dt className="font-semibold">Source code</dt>
        <dd>
          {harness.open_source ? 'Open source' : 'Closed source'}
          {harness.repo_url ? (
            <>
              {' · '}
              <a className={`${link} break-all`} href={harness.repo_url} target="_blank" rel="noopener noreferrer">
                {harness.repo_url}
              </a>
            </>
          ) : null}
        </dd>
        <dt className="font-semibold">Sign-in methods</dt>
        <dd>{harness.sign_in_methods.map((method) => SIGN_IN_LABELS[method]).join(', ') || 'Not recorded'}</dd>
      </dl>

      {data.providers
        .filter((provider) => provider.plans.length > 0)
        .map((provider) => (
          <section key={provider.id} aria-labelledby={`provider-${provider.id}`}>
            <h2 id={`provider-${provider.id}`} className="mb-2 text-lg font-semibold">
              <a className={link} href={providerPath(provider.id)}>
                {provider.name}
              </a>
            </h2>
            <RuleList
              today={today}
              items={provider.plans.map((plan) => ({
                label: plan.name,
                sublabel: `${formatUsd(plan.price_usd_month)}/mo`,
                rule: getRule(provider.id, plan.id, harness.id),
              }))}
            />
          </section>
        ))}

      <CopyLinkButton path={harnessPath(harness.id)} label="Copy link to this page" />
    </div>
  );
}

function ProviderPage({ provider }: { provider: Provider }) {
  const { data, today } = loadSite();
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Matrix', href: '/' }, { label: provider.name }]} />
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{provider.name} subscriptions in agent harnesses</h1>
        <p className={`mt-2 ${muted}`}>
          {describeCounts(countStatuses(providerRules(provider)))} ·{' '}
          <a className={link} href={provider.url} target="_blank" rel="noopener noreferrer">
            Provider website
          </a>
        </p>
      </div>

      {provider.plans.map((plan) => (
        <section key={plan.id} aria-labelledby={`plan-${plan.id}`}>
          <h2 id={`plan-${plan.id}`} className="mb-2 text-lg font-semibold">
            <a className={link} href={planPath(provider.id, plan.id)}>
              {plan.name}
            </a>{' '}
            <span className={`text-sm font-normal ${muted}`}>{formatUsd(plan.price_usd_month)}/mo</span>
          </h2>
          <RuleList
            today={today}
            items={data.harnesses.map((harness) => ({ label: harness.name, rule: getRule(provider.id, plan.id, harness.id) }))}
          />
        </section>
      ))}

      <CopyLinkButton path={providerPath(provider.id)} label="Copy link to this page" />
    </div>
  );
}

export default async function SlugPage({ params }: Props) {
  const { slug } = await params;
  const harness = getHarness(slug);
  if (harness) return <HarnessPage harness={harness} />;
  const provider = getProvider(slug);
  if (provider) return <ProviderPage provider={provider} />;
  notFound();
}
