import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { getHarness, getPlan, getProvider, getRule, loadSite, STATUSES, type Status } from './data';
import { formatDate, isPast } from './dates';
import { OG_IMAGE_SIZE } from './og-size';
import { SITE_NAME, SITE_TITLE, SITE_URL } from './site';
import { cellLabel, STATUS_META } from './status';
import { countStatuses, type StatusCounts } from './summary';

export const OG_SIZE = OG_IMAGE_SIZE;

interface OgSpec {
  eyebrow: string;
  title: string;
  /** A single large status pill (cell images). */
  status?: Status;
  /** Text inside the pill; defaults to the status label. The two kinds of unknown differ. */
  statusLabel?: string;
  /** Small pills with counts (plan, harness and provider images). */
  counts?: StatusCounts;
  detail?: string;
}

let fonts: { name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[] | undefined;

function loadFonts() {
  if (!fonts) {
    const dir = path.join(process.cwd(), 'node_modules', '@fontsource', 'inter', 'files');
    fonts = [
      { name: 'Inter', data: fs.readFileSync(path.join(dir, 'inter-latin-400-normal.woff')), weight: 400, style: 'normal' },
      { name: 'Inter', data: fs.readFileSync(path.join(dir, 'inter-latin-700-normal.woff')), weight: 700, style: 'normal' },
    ];
  }
  return fonts;
}

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Every OG image the site needs, as paths relative to /og/ (e.g. `cell/acme/max/tool.png`). */
export function listOgImagePaths(): string[] {
  const { data } = loadSite();
  const paths = ['site.png'];
  for (const harness of data.harnesses) paths.push(`harness/${harness.id}.png`);
  for (const provider of data.providers) {
    paths.push(`provider/${provider.id}.png`);
    for (const plan of provider.plans) {
      paths.push(`plan/${provider.id}/${plan.id}.png`);
      for (const harness of data.harnesses) paths.push(`cell/${provider.id}/${plan.id}/${harness.id}.png`);
    }
  }
  return paths;
}

function specFor(segments: string[]): OgSpec | undefined {
  const { data } = loadSite();
  const last = segments.at(-1);
  if (!last?.endsWith('.png')) return undefined;
  const [kind, ...rest] = [...segments.slice(0, -1), last.slice(0, -'.png'.length)];

  if (kind === 'site' && rest.length === 0) {
    return {
      eyebrow: 'A sourced matrix',
      title: SITE_TITLE,
      counts: countStatuses(
        data.providers.flatMap((provider) =>
          provider.plans.flatMap((plan) => data.harnesses.map((harness) => getRule(provider.id, plan.id, harness.id))),
        ),
      ),
    };
  }
  if (kind === 'harness' && rest.length === 1) {
    const harness = getHarness(rest[0]!);
    if (!harness) return undefined;
    return {
      eyebrow: 'Which subscriptions work in',
      title: harness.name,
      counts: countStatuses(
        data.providers.flatMap((provider) => provider.plans.map((plan) => getRule(provider.id, plan.id, harness.id))),
      ),
    };
  }
  if (kind === 'provider' && rest.length === 1) {
    const provider = getProvider(rest[0]!);
    if (!provider) return undefined;
    return {
      eyebrow: 'Where you can use plans from',
      title: provider.name,
      counts: countStatuses(
        provider.plans.flatMap((plan) => data.harnesses.map((harness) => getRule(provider.id, plan.id, harness.id))),
      ),
    };
  }
  if (kind === 'plan' && rest.length === 2) {
    const found = getPlan(rest[0]!, rest[1]!);
    if (!found) return undefined;
    return {
      eyebrow: `Where you can use ${found.provider.name}`,
      title: found.plan.name,
      counts: countStatuses(data.harnesses.map((harness) => getRule(found.provider.id, found.plan.id, harness.id))),
    };
  }
  if (kind === 'cell' && rest.length === 3) {
    const found = getPlan(rest[0]!, rest[1]!);
    const harness = getHarness(rest[2]!);
    if (!found || !harness) return undefined;
    const rule = getRule(found.provider.id, found.plan.id, harness.id);
    const details: string[] = [];
    if (rule.status === 'pilot' && rule.pilot_ends) {
      details.push(`Pilot ${isPast(rule.pilot_ends, loadSite().today) ? 'ended' : 'ends'} ${formatDate(rule.pilot_ends)}`);
    }
    if (rule.last_verified) details.push(`${rule.status === 'unknown' ? 'Checked' : 'Verified'} ${formatDate(rule.last_verified)}`);
    return {
      eyebrow: `Can I use my ${found.provider.name} subscription?`,
      title: `${found.plan.name} in ${harness.name}`,
      status: rule.status,
      statusLabel: cellLabel(rule),
      detail: details.join('  ·  '),
    };
  }
  return undefined;
}

function OgImage({ spec, isSample }: { spec: OgSpec; isSample: boolean }) {
  const host = new URL(SITE_URL).host;
  const accent = spec.status ? STATUS_META[spec.status].og.background : '#a1a1aa';
  return (
    <div style={{ width: OG_SIZE.width, height: OG_SIZE.height, display: 'flex', backgroundColor: '#0b0b0f' }}>
      <div style={{ display: 'flex', width: 24, height: '100%', backgroundColor: accent }} />
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          color: '#fafafa',
          fontFamily: 'Inter',
          padding: '52px 64px 48px 56px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#e4e4e7' }}>{SITE_NAME}</div>
          {isSample ? (
            <div
              style={{
                display: 'flex',
                fontSize: 24,
                fontWeight: 700,
                color: '#0b0b0f',
                backgroundColor: '#facc15',
                padding: '6px 18px',
                borderRadius: 8,
              }}
            >
              SAMPLE DATA
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 34, color: '#a1a1aa' }}>{truncate(spec.eyebrow, 60)}</div>
          <div
            style={{
              display: 'flex',
              marginTop: 12,
              fontSize: spec.title.length > 34 ? 60 : 76,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: '-0.02em',
            }}
          >
            {truncate(spec.title, 64)}
          </div>

          {spec.status ? (
            <div style={{ display: 'flex', alignItems: 'center', marginTop: 36 }}>
              <div
                style={{
                  display: 'flex',
                  fontSize: 52,
                  fontWeight: 700,
                  padding: '14px 40px',
                  borderRadius: 18,
                  backgroundColor: STATUS_META[spec.status].og.background,
                  color: STATUS_META[spec.status].og.text,
                }}
              >
                {spec.statusLabel ?? STATUS_META[spec.status].label}
              </div>
            </div>
          ) : null}

          {spec.counts ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 32 }}>
              {STATUSES.filter((status) => spec.counts![status] > 0).map((status) => (
                <div
                  key={status}
                  style={{
                    display: 'flex',
                    fontSize: 30,
                    fontWeight: 700,
                    padding: '10px 22px',
                    marginRight: 14,
                    marginBottom: 14,
                    borderRadius: 12,
                    backgroundColor: STATUS_META[status].og.background,
                    color: STATUS_META[status].og.text,
                  }}
                >
                  {`${spec.counts![status]} ${STATUS_META[status].label}`}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 28, color: '#a1a1aa' }}>
          <div style={{ display: 'flex' }}>{spec.detail ?? 'Every cell links to its source'}</div>
          <div style={{ display: 'flex' }}>{host}</div>
        </div>
      </div>
    </div>
  );
}

/** Renders one OG image to PNG, or returns undefined for an unknown path. */
export async function renderOgImage(segments: string[]): Promise<Buffer | undefined> {
  const spec = specFor(segments);
  if (!spec) return undefined;
  const svg = await satori(<OgImage spec={spec} isSample={loadSite().isSample} />, { ...OG_SIZE, fonts: loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_SIZE.width } }).render().asPng();
}
