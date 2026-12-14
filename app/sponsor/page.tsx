import type { Metadata } from 'next';
import { SponsorGrid } from '@/components/SponsorGrid';
import { buttonPrimary, link, muted } from '@/components/ui';
import { pageMetadata } from '@/lib/metadata';
import { ogImagePath } from '@/lib/routes';
import { getSiteConfig } from '@/lib/site';
import { getSponsorConfig } from '@/lib/sponsors';

const TITLE = 'Sponsor this site';
const DESCRIPTION = 'Put your tool in front of people choosing how to run AI agents on their subscriptions.';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/sponsor/',
  image: ogImagePath.site(),
  imageAlt: TITLE,
});

export default function SponsorPage() {
  const { price_label: priceLabel, slots, sponsors } = getSponsorConfig();
  const { contact_email: email, x_handle: xHandle } = getSiteConfig();
  const free = slots - sponsors.length;
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent('Sponsor slot enquiry')}` : undefined;
  const xUrl = xHandle ? `https://x.com/${xHandle}` : undefined;

  return (
    <div className="space-y-8">
      <div className="max-w-3xl space-y-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{TITLE}</h1>
        <p>
          {DESCRIPTION} There are {slots} fixed slots on the home page, each with a logo, one line and a link.{' '}
          {free > 0 ? `${free} ${free === 1 ? 'is' : 'are'} free right now.` : 'All of them are taken right now; ask about the waiting list.'}
        </p>
      </div>

      <dl className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <dt className={`text-sm font-semibold ${muted}`}>Price per slot</dt>
          <dd className="mt-1 text-xl font-bold" data-testid="sponsor-price">
            {priceLabel}
          </dd>
        </div>
        <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <dt className={`text-sm font-semibold ${muted}`}>Traffic</dt>
          <dd className="mt-1">Traffic stats are coming. The site is new, so there are no numbers to show yet.</dd>
        </div>
      </dl>

      <div className="max-w-3xl space-y-3">
        <h2 className="text-lg font-semibold">How it works</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Sponsors never influence the matrix. Every status comes from a published source, and sponsored links are marked as such.</li>
          <li>There is no checkout yet. {mailto ? 'Email' : 'Get in touch'} to ask about a slot and it will be set up by hand.</li>
        </ul>
        {mailto ? (
          <>
            <p>
              <a className={buttonPrimary} href={mailto}>
                Email about a sponsor slot
              </a>
            </p>
            <p className={`text-sm ${muted}`}>
              Or write to{' '}
              <a className={link} href={mailto}>
                {email}
              </a>
              .
            </p>
          </>
        ) : xUrl ? (
          <p>
            <a className={buttonPrimary} href={xUrl} rel="noopener" data-testid="sponsor-contact">
              Message @{xHandle} on X about a slot
            </a>
          </p>
        ) : null}
      </div>

      <SponsorGrid />
    </div>
  );
}
