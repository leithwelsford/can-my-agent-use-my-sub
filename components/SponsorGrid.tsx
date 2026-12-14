import Link from 'next/link';
import { getSponsorSlots, hasBookedSponsors } from '@/lib/sponsors';
import { focusRing, muted } from './ui';

/**
 * A fixed grid of sponsor slots. Every card has the same size, so nothing shifts as it loads.
 * With `hideWhenEmpty` the whole section is left out until the first sponsor is booked, so
 * the home page never shows a wall of empty slots; /sponsor always shows it as a preview.
 */
export function SponsorGrid({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  if (hideWhenEmpty && !hasBookedSponsors()) return null;
  const slots = getSponsorSlots();
  return (
    <section aria-labelledby="sponsors-heading">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="sponsors-heading" className="text-lg font-semibold">
          Sponsors
        </h2>
        <Link href="/sponsor/" prefetch={false} className={`text-sm underline underline-offset-2 ${focusRing}`}>
          Sponsor this site
        </Link>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {slots.map((sponsor, index) => (
          <li key={sponsor ? sponsor.url : `empty-${index}`}>
            {sponsor ? (
              <a
                href={sponsor.url}
                target="_blank"
                rel="sponsored noopener"
                className={`flex h-28 flex-col justify-center gap-1 rounded-lg border border-zinc-200 p-3 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600 ${focusRing}`}
              >
                <span className="flex items-center gap-2">
                  {sponsor.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- static export, fixed-size logo
                    <img src={sponsor.logo} alt="" width={28} height={28} loading="lazy" decoding="async" className="size-7 shrink-0 rounded" />
                  ) : null}
                  <span className="font-semibold">{sponsor.name}</span>
                </span>
                <span className={`line-clamp-2 text-sm ${muted}`}>{sponsor.tagline}</span>
              </a>
            ) : (
              <Link
                href="/sponsor/"
                prefetch={false}
                className={`flex h-28 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-300 p-3 text-center hover:border-zinc-500 dark:border-zinc-700 dark:hover:border-zinc-500 ${focusRing}`}
              >
                <span className="font-semibold">Your tool here</span>
                <span className={`text-sm ${muted}`}>Sponsor this slot</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
