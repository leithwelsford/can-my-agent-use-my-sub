import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { CostComparison } from '@/components/CostComparison';
import { RuleList } from '@/components/RuleList';
import { link, muted } from '@/components/ui';
import { formatUsd } from '@/lib/cost';
import { getModel, getPlan, getRule, loadSite } from '@/lib/data';
import { pageMetadata } from '@/lib/metadata';
import { ogImagePath, planPath, providerPath } from '@/lib/routes';
import { countStatuses, describeCounts } from '@/lib/summary';

export const dynamicParams = false;

export function generateStaticParams() {
  const { data } = loadSite();
  return data.providers.flatMap((provider) => provider.plans.map((plan) => ({ slug: provider.id, plan: plan.id })));
}

type Props = { params: Promise<{ slug: string; plan: string }> };

const planRules = (providerId: string, planId: string) =>
  loadSite().data.harnesses.map((harness) => getRule(providerId, planId, harness.id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, plan: planId } = await params;
  const found = getPlan(slug, planId);
  if (!found) return {};
  const { provider, plan } = found;
  const counts = describeCounts(countStatuses(planRules(provider.id, plan.id)));
  return pageMetadata({
    title: `${plan.name}: which agent harnesses can use it?`,
    description: `Where the ${provider.name} ${plan.name} subscription (${formatUsd(plan.price_usd_month)}/month) works in third-party agent harnesses, with sources, plus what the same usage would cost through the API. Currently: ${counts}.`,
    path: planPath(provider.id, plan.id),
    image: ogImagePath.plan(provider.id, plan.id),
    imageAlt: `${plan.name} in agent harnesses: ${counts}`,
  });
}

export default async function PlanPage({ params }: Props) {
  const { slug, plan: planId } = await params;
  const found = getPlan(slug, planId);
  if (!found) notFound();
  const { provider, plan } = found;
  const { data, today } = loadSite();
  const rules = planRules(provider.id, plan.id);
  const models = plan.api_equivalent_models.flatMap((id) => {
    const model = getModel(id);
    return model ? [model] : [];
  });

  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ label: 'Matrix', href: '/' }, { label: provider.name, href: providerPath(provider.id) }, { label: plan.name }]} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{plan.name}: which agent harnesses can use it?</h1>
        <p className="mt-2">
          <strong>{formatUsd(plan.price_usd_month)} a month</strong> from{' '}
          <a className={link} href={provider.url} target="_blank" rel="noopener noreferrer">
            {provider.name}
          </a>
        </p>
        {plan.billing_notes ? <p className={`mt-1 max-w-3xl text-sm ${muted}`}>{plan.billing_notes}</p> : null}
        <p className={`mt-2 ${muted}`}>In {data.harnesses.length} harnesses: {describeCounts(countStatuses(rules))}</p>
      </div>

      <section aria-labelledby="harnesses-heading">
        <h2 id="harnesses-heading" className="mb-2 text-lg font-semibold">
          Harness by harness
        </h2>
        <RuleList today={today} items={data.harnesses.map((harness, index) => ({ label: harness.name, rule: rules[index]! }))} />
      </section>

      <section aria-labelledby="cost-heading" id="cost">
        <h2 id="cost-heading" className="mb-2 text-lg font-semibold">
          Subscription or API: what would the same usage cost?
        </h2>
        <CostComparison planName={plan.name} planPriceUsdMonth={plan.price_usd_month} models={models} />
      </section>

      <CopyLinkButton path={planPath(provider.id, plan.id)} label="Copy link to this page" />
    </div>
  );
}
