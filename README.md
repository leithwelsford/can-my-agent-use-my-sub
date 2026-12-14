# Can my agent use my sub?

A static site with one job: a sourced matrix that answers **"can I use my AI subscription inside agent
harness X, how, and what would the same usage cost through the API?"**

Rows are subscription plans grouped by provider, columns are agent harnesses, and every cell links to the
provider's own words. A cell with no source is `unknown`; nothing is filled in from memory.

> Not legal advice. Rules change; always check the provider's terms. This project is independent and is not
> affiliated with any provider or harness it lists.

- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [Add or update a rule](#add-or-update-a-rule)
- [Site settings](#site-settings)
- [Deploy to Cloudflare Pages](#deploy-to-cloudflare-pages)
- [How it is put together](#how-it-is-put-together)

## Run it locally

Needs Node 22 or newer (see `.nvmrc`).

```bash
npm ci
```

```bash
npm run dev
```

The dev server runs at http://localhost:3000.

To build the static site into `out/` and serve it the way a static host would:

```bash
npm run build
```

```bash
npm run serve
```

`npm run serve` serves `out/` at http://127.0.0.1:4173.

**Sample data.** The site reads `data/`. While `data/` does not exist it falls back to the fictional fixtures
in `tests/fixtures/data/` and shows a yellow "Sample data" banner on every page (and tells search engines not
to index the build). As soon as `data/` exists, the banner disappears and the real data is used.

## Tests

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (Vitest): the cost function, schema validation including every build-failing case, RSS, report links |
| `npm run validate` | Validates `data/` (or the fixtures) against the data contract; runs automatically before every build |
| `npm run build` | Validation, then the static export to `out/` |
| `npm run test:e2e` | Playwright smoke test against the built site in `out/` (run `npm run build` first) |

The smoke test needs a Chromium that matches the pinned Playwright version. Install it once with:

```bash
npx playwright install chromium
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of the above on every pull request and on pushes to `main`.

## Add or update a rule

All data lives in `data/` as YAML, so every change is a reviewable pull request and the git history is the
audit trail.

```
data/
  providers/{provider}.yaml                   one file per provider, with its plans
  harnesses/{harness}.yaml                    one file per agent harness
  rules/{provider}__{plan}__{harness}.yaml    one file per cell of the matrix
  pricing/api.yaml                            API prices per model
  changes.yaml                                the changelog shown on /changes and in the RSS feed
```

### The sourcing rule

**Never fill a cell from memory.** Every rule whose status is anything other than `unknown` must have at least
one entry in `sources`, with the URL, a direct quote from that page and the date you retrieved it. Prefer the
provider's own terms, help centre or official announcement. If you cannot find a source, the status is
`unknown`. The build fails if a non-`unknown` rule has no source. That includes `not-supported`: cite the
harness's own sign-in or supported-providers documentation.

There are two kinds of unknown, and the site words them differently:

- **No rule file** means "not yet researched". Nobody has looked.
- **A rule file with `status: unknown`** means "checked on `last_verified`, no official statement found". Write
  one after you have looked and found nothing, and say in `summary` what you checked.

### Steps

1. **Find or create the rule file.** It is named `{provider}__{plan}__{harness}.yaml` with two underscores
   between the parts, for example `data/rules/acme-ai__max__example-code.yaml`. The three ids must match an
   existing provider file name, a plan `id` inside that provider file, and a harness file name. A plan and
   harness pair with no rule file is shown as "Not yet researched".
2. **Fill in the fields** (see below). Set `last_verified` to the day you checked the source.
3. **If the rule changed**, add an entry at the top of `data/changes.yaml`.
4. **Check it**: `npm run validate`, then `npm run build` if you want to see it.
5. **Open a pull request.** CI runs the same validation.

### Rule fields

A made-up example (Acme AI and ExampleCode are fictional):

```yaml
status: pilot                 # allowed | pilot | extra-usage | grey | prohibited | api-only | not-supported | unknown
sign_in_method: oauth         # oauth | api-key | cli-login-reuse | official-sdk | none
summary: Acme Max can be used in ExampleCode during a limited pilot.   # one plain sentence
how_to: Open ExampleCode, choose "Sign in with Acme" and approve the request.   # optional
pilot_ends: 2027-01-31        # optional; use it with status "pilot"
ban_risk_notes: Access ends when the pilot ends.                       # optional
sources:                      # required unless status is "unknown"
  - url: https://example.com/acme-ai/pilot
    quote: During the pilot, Max members can use their plan in selected third-party apps.
    retrieved: 2026-12-08
last_verified: 2026-12-09
```

| Field | Required | Notes |
| --- | --- | --- |
| `status` | yes | One of the eight statuses below. |
| `sign_in_method` | unless `unknown` | `oauth`, `api-key`, `cli-login-reuse`, `official-sdk` or `none`. Use `none` for `not-supported`. |
| `summary` | unless `unknown` | The rule in one plain sentence. For an `unknown` file, what you checked. |
| `sources` | unless `unknown` | List of `{url, quote, retrieved}`; all three are required in each entry. |
| `last_verified` | unless `unknown` | The date you last checked the sources. For an `unknown` file, the date you looked. |
| `how_to` | no | Short steps to get it working. |
| `pilot_ends` | no | End date of a pilot. |
| `ban_risk_notes` | no | What is known about the risk to the account. |

Statuses:

| Status | Meaning |
| --- | --- |
| `allowed` | The provider's published rules permit it with the subscription. |
| `pilot` | Allowed for a limited time; set `pilot_ends`. |
| `extra-usage` | Works, but bills extra usage rather than the plan limits. |
| `grey` | No official statement either way; works but risky. |
| `prohibited` | Explicitly banned; link the clause. |
| `api-only` | The harness needs an API key; the subscription does not apply. |
| `not-supported` | The harness cannot sign in with this provider's plan at all (for example a provider's own tool paired with another company's plan). Shown as a quiet, muted cell. |
| `unknown` | Checked, and no official statement was found. Leave the file out entirely if nobody has researched the cell yet. |

Two short examples (fictional again). A `not-supported` rule is sourced like any other:

```yaml
status: not-supported
sign_in_method: none
summary: ExampleCode only signs in with Acme accounts, so Globex Pro cannot be used in it.
sources:
  - url: https://example.com/example-code/docs/sign-in
    quote: ExampleCode supports signing in with an Acme AI account.
    retrieved: 2026-12-08
last_verified: 2026-12-08
```

An `unknown` rule file records that you looked and found nothing:

```yaml
status: unknown
sign_in_method: none
summary: The Acme terms and help centre were checked and neither mentions ExampleCode.
sources: []
last_verified: 2026-12-08
```

Conventions that apply everywhere:

- Dates are ISO `YYYY-MM-DD`.
- Ids are lowercase kebab-case (`a-z`, `0-9`, single hyphens) and never contain `__`. Model ids in the pricing
  file may also contain dots.
- Provider ids and harness ids share the top-level URL space (`/{provider}/{plan}` and `/{harness}`), so they
  must not collide with each other or with a reserved route (`changes`, `sponsor`, `report`, `og` and the
  others listed in `lib/routes.ts`).

### Other files

`data/providers/{id}.yaml`:

```yaml
name: Acme AI
url: https://example.com/acme-ai
plans:
  - id: max
    name: Acme Max
    price_usd_month: 200
    billing_notes: Billed monthly.
    api_equivalent_models: [acme-large-1]   # ids from data/pricing/api.yaml; drives the cost comparison
```

`data/harnesses/{id}.yaml`:

```yaml
name: ExampleCode
url: https://example.com/example-code
open_source: true
repo_url: https://example.com/example-code/repo   # optional
sign_in_methods: [oauth, api-key]
```

`data/pricing/api.yaml`:

```yaml
models:
  - id: acme-large-1
    provider: acme-ai
    name: Acme Large 1
    input_usd_per_mtok: 5
    output_usd_per_mtok: 25
    source_url: https://example.com/acme-ai/pricing
    retrieved: 2026-12-08
```

`data/changes.yaml` is a list, in any order (the site sorts it newest first):

```yaml
- date: 2026-12-09
  title: Acme starts a third-party pilot for Max
  summary: Acme Max can be used in ExampleCode until 31 January 2027.
  provider: acme-ai
  plans: [max]                # optional
  harnesses: [example-code]   # optional
  source_url: https://example.com/acme-ai/pilot
```

### What validation does

The build **fails** when:

- a rule with a status other than `unknown` has no source, or is missing `summary`, `sign_in_method` or
  `last_verified`;
- a rule file names a provider, plan or harness that does not exist, or is not named
  `{provider}__{plan}__{harness}.yaml`;
- a plan's `api_equivalent_models` lists an id that is not in `data/pricing/api.yaml`;
- a provider id collides with a harness id, or either collides with a reserved route;
- a file does not match its schema (unknown status, bad date, missing field, invalid YAML).

The build only **warns** when:

- `last_verified` is more than 30 days old. The cell gets a "stale" badge in the UI instead;
- a pilot's `pilot_ends` date has passed;
- a `not-supported` rule has a `sign_in_method` other than `none`;
- an `unknown` rule file has no `last_verified` or no `summary`;
- a file contains a key that is not part of the contract (usually a typo).

## Site settings

| File or variable | What it controls |
| --- | --- |
| `content/site.yaml` | Contact email (optional; leave empty to show none), the GitHub repo that "report a change" opens issues on, the X handle used in card tags |
| `content/sponsors.yaml` | The sponsor price label shown on `/sponsor`, the number of slots (8) and the sponsors in them |
| `NEXT_PUBLIC_SITE_URL` | Public base URL, no trailing slash. Used for canonical links, Open Graph and Twitter image URLs, the sitemap and the RSS feed. Defaults to the placeholder `https://canmyagentusemysub.example` |
| `NEXT_PUBLIC_VERCEL_ANALYTICS` | Set to `1` to load Vercel Web Analytics. It only counts visits on a Vercel project that has Web Analytics switched on. Unset means the script is not loaded |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Turns on Plausible analytics for that domain. Unset means the Plausible script is not loaded |
| `NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL` | Optional. Overrides the Plausible script URL (default `https://plausible.io/js/script.js`) |
| `DATA_DIR` | Optional. Reads data from another directory instead of `data/` |

All of these are read at build time; change one and rebuild.

To add a sponsor, add an entry under `sponsors:` in `content/sponsors.yaml` (name, tagline, url and an optional
logo placed in `public/sponsors/`). Empty slots read "Your tool here" and link to `/sponsor`.
The home page shows the grid only once at least one sponsor is listed; `/sponsor` always shows it.

"Report a change" opens a prefilled issue on the repo in `content/site.yaml`, or an email to the contact
address when one is set. Visitors can only open that issue if the repository is public. With no contact
address, the sponsor page links to the X account instead.

## Deploy to Cloudflare Pages

The site is a plain static export, so any static host works. For Cloudflare Pages, connect the repository
through the Git integration and use these settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | `None` |
| Build command | `npm run build` |
| Build output directory | `out` |
| Root directory | `/` (leave empty) |

Environment variables (set for Production, and for Preview if you want previews to behave the same):

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `NEXT_PUBLIC_SITE_URL` | The public URL, for example `https://your-domain.example` (no trailing slash) |
| `NEXT_PUBLIC_VERCEL_ANALYTICS` | Optional. `1` to use Vercel Web Analytics, after switching it on for the project in Vercel |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Optional. Your domain as registered in Plausible |
| `NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL` | Optional. Only if you self-host or proxy Plausible |

Notes:

- `NEXT_PUBLIC_SITE_URL` must be set before sharing links, otherwise the share-image URLs point at the
  placeholder domain.
- Pages are emitted as `path/index.html` (`trailingSlash: true`), so links end in a slash and work on any
  static host. `out/404.html` is the not-found page.
- Stale badges in the static HTML are computed on the day of the build. The matrix on the home page
  re-checks them in the browser, but the other pages only update when the site is rebuilt, so trigger a
  rebuild now and then (any push to `main` does it, or use a Cloudflare deploy hook on a schedule).

## How it is put together

- **Next.js App Router, TypeScript, Tailwind**, exported statically (`output: 'export'`). No server code, no
  database, no accounts, no payments.
- `lib/data/` holds the zod schemas (`schema.ts`), the cross-file validation (`validate.ts`) and the loader
  (`load.ts`).
- `components/MatrixExplorer.tsx` is the matrix with its filters, search and detail drawer. It is the only
  sizeable client-side component; the rest is static HTML.
- `lib/cost.ts` has the single pure function behind the cost comparison, and the usage assumption it uses.
- `app/og/[...path]/route.tsx` renders the share images at build time with Satori and resvg into
  `out/og/**.png`. `app/rss.xml/route.ts` does the same for the feed.
- `lib/routes.ts` lists the reserved top-level routes. Add any new top-level page there.
