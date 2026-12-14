import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { CellDetail } from '@/components/CellDetail';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { buttonSecondary, link } from '@/components/ui';
import { getHarness, getPlan, getRule, loadSite } from '@/lib/data';
import { toMatrixCell } from '@/lib/matrix';
import { pageMetadata } from '@/lib/metadata';
import { cellPath, harnessPath, ogImagePath, planPath, providerPath, reportPath } from '@/lib/routes';
import { cellLabel } from '@/lib/status';

export const dynamicParams = false;

export function generateStaticParams() {
  const { data } = loadSite();
  return data.providers.flatMap((provider) =>
    provider.plans.flatMap((plan) => data.harnesses.map((harness) => ({ slug: provider.id, plan: plan.id, harness: harness.id }))),
  );
}

type Props = { params: Promise<{ slug: string; plan: string; harness: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, plan: planId, harness: harnessId } = await params;
  const found = getPlan(slug, planId);
  const harness = getHarness(harnessId);
  if (!found || !harness) return {};
  const { provider, plan } = found;
  const rule = getRule(provider.id, plan.id, harness.id);
  const label = cellLabel(rule);
  return {
    ...pageMetadata({
      title: `Can I use ${plan.name} in ${harness.name}? ${label}`,
      description: `${label}. ${rule.summary || `Nobody has checked ${provider.name} ${plan.name} in ${harness.name} yet.`}`,
      path: cellPath(provider.id, plan.id, harness.id),
      image: ogImagePath.cell(provider.id, plan.id, harness.id),
      imageAlt: `${plan.name} in ${harness.name}: ${label}`,
    }),
    // Kept out of search results until someone has researched the cell.
    ...(rule.researched ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function CellPage({ params }: Props) {
  const { slug, plan: planId, harness: harnessId } = await params;
  const found = getPlan(slug, planId);
  const harness = getHarness(harnessId);
  if (!found || !harness) notFound();
  const { provider, plan } = found;
  const { today } = loadSite();
  const rule = getRule(provider.id, plan.id, harness.id);
  const reportHref = reportPath(provider.id, plan.id, harness.id);

  return (
    <div className="max-w-3xl space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Matrix', href: '/' },
          { label: provider.name, href: providerPath(provider.id) },
          { label: plan.name, href: planPath(provider.id, plan.id) },
          { label: harness.name },
        ]}
      />

      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        Can I use {plan.name} in {harness.name}?
      </h1>

      <CellDetail cell={toMatrixCell(rule)} today={today} reportHref={reportHref} />

      <div className="flex flex-wrap gap-2">
        <CopyLinkButton path={cellPath(provider.id, plan.id, harness.id)} />
        <a className={buttonSecondary} href={reportHref}>
          Report a change
        </a>
      </div>

      <ul className="space-y-1 text-sm">
        <li>
          <a className={link} href={planPath(provider.id, plan.id)}>
            {plan.name} in every harness, and what it would cost through the API
          </a>
        </li>
        <li>
          <a className={link} href={harnessPath(harness.id)}>
            Every subscription in {harness.name}
          </a>
        </li>
        <li>
          <Link className={link} href="/" prefetch={false}>
            The full matrix
          </Link>
        </li>
      </ul>
    </div>
  );
}
