import type { Metadata } from 'next';
import { ReportForm } from '@/components/ReportForm';
import { link, muted } from '@/components/ui';
import { loadSite } from '@/lib/data';
import { pageMetadata } from '@/lib/metadata';
import { buildMailtoUrl } from '@/lib/report';
import { ogImagePath } from '@/lib/routes';
import { getSiteConfig } from '@/lib/site';

const TITLE = 'Report a change';
const DESCRIPTION = 'Spotted a rule that changed, or know the answer for an unknown cell? Send the cell, a link to the source and a short note.';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/report/',
  image: ogImagePath.site(),
  imageAlt: TITLE,
});

export default function ReportPage() {
  const { data } = loadSite();
  const { github_repo: repo, contact_email: email } = getSiteConfig();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{TITLE}</h1>
        <p className="mt-2">{DESCRIPTION}</p>
        <p className={`mt-2 text-sm ${muted}`}>
          Reports are reviewed by a person and checked against the source before anything on the site changes.
        </p>
      </div>

      <ReportForm
        repo={repo}
        email={email}
        providers={data.providers.map((provider) => ({
          id: provider.id,
          name: provider.name,
          plans: provider.plans.map((plan) => ({ id: plan.id, name: plan.name })),
        }))}
        harnesses={data.harnesses.map((harness) => ({ id: harness.id, name: harness.name }))}
      />

      <noscript>
        <p>
          This form needs JavaScript. Without it, you can{' '}
          <a className={link} href={`https://github.com/${repo}/issues/new`}>
            open an issue on GitHub
          </a>
          {email ? (
            <>
              {' '}
              or{' '}
              <a className={link} href={buildMailtoUrl(email, { cell: '', link: '', note: '' })}>
                send an email
              </a>
            </>
          ) : null}
          .
        </p>
      </noscript>
    </div>
  );
}
