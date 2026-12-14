import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

const sponsorSchema = z.object({
  name: z.string().min(1),
  tagline: z.string().min(1).max(120),
  url: z.string().url(),
  /** Path under public/, e.g. /sponsors/example-tool.svg. */
  logo: z.preprocess((value) => (value === null || value === '' ? undefined : value), z.string().startsWith('/').optional()),
});

export const sponsorConfigSchema = z
  .object({
    price_label: z.string().min(1),
    slots: z.number().int().min(1).max(12).default(8),
    sponsors: z.preprocess((value) => (value === null || value === undefined ? [] : value), z.array(sponsorSchema)),
  })
  .refine((config) => config.sponsors.length <= config.slots, {
    message: 'there are more sponsors than slots',
    path: ['sponsors'],
  });

export type Sponsor = z.output<typeof sponsorSchema>;
export type SponsorConfig = z.output<typeof sponsorConfigSchema>;

let cached: SponsorConfig | undefined;

export function getSponsorConfig(): SponsorConfig {
  if (!cached) {
    const file = path.join(process.cwd(), 'content', 'sponsors.yaml');
    cached = sponsorConfigSchema.parse(parseYaml(fs.readFileSync(file, 'utf8')));
  }
  return cached;
}

/** True once at least one sponsor is booked. Until then the home page leaves the grid out. */
export function hasBookedSponsors(config: SponsorConfig = getSponsorConfig()): boolean {
  return config.sponsors.length > 0;
}

/** The grid always has `slots` entries; `undefined` marks an empty slot. */
export function getSponsorSlots(config: SponsorConfig = getSponsorConfig()): (Sponsor | undefined)[] {
  return Array.from({ length: config.slots }, (_, index) => config.sponsors[index]);
}
