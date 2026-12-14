import fs from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * Smoke test against the built static site in out/. It makes no assumptions about
 * which providers or harnesses exist, so it passes with the sample fixtures and
 * with real data alike.
 */

// The site falls back to sample data (and must say so) only when data/ is absent.
const expectSampleBanner = !process.env.DATA_DIR && !fs.existsSync('data');

test('the matrix loads and a cell opens its detail drawer', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Can my agent use my AI subscription?');
  await expect(page.getByTestId('disclaimer')).toContainText('Not legal advice');
  await expect(page.getByTestId('sample-banner')).toHaveCount(expectSampleBanner ? 1 : 0);

  // The legend explains every status, including the quiet "not supported" one.
  await page.getByText('What the statuses mean').click();
  await expect(page.locator('details dt')).toHaveCount(8);
  await expect(page.locator('details dt', { hasText: 'Not supported' })).toBeVisible();

  const cells = page.locator('table a[data-cell]');
  expect(await cells.count()).toBeGreaterThan(0);

  // "Not supported" never counts as working without extra cost.
  await page.getByLabel(/Works without extra cost/).check();
  await expect(page.locator('table a[data-status="not-supported"]:not(.opacity-30)')).toHaveCount(0);
  await page.getByLabel(/Works without extra cost/).uncheck();
  expect(await page.locator('table tbody th[scope="row"]').count()).toBeGreaterThan(0);

  // The page must not scroll sideways on a phone; only the matrix itself does.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  const cell = cells.first();
  const key = await cell.getAttribute('data-cell');
  await cell.click();

  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(drawer.getByText('Sign-in', { exact: true })).toBeVisible();
  await expect(drawer.getByTestId('cell-permalink')).toHaveAttribute('href', `/${key}/`);
  await expect(page).toHaveURL(new RegExp(`#cell=${key}$`));

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  // Searching for something that cannot match empties the matrix and offers a reset.
  await page.getByRole('searchbox').fill('zzz-no-such-thing-zzz');
  await expect(page.getByText('Nothing matches those filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  expect(await cells.count()).toBeGreaterThan(0);
});

test('an unknown cell says which kind of unknown it is and offers to take a report', async ({ page }) => {
  await page.goto('/');
  const unknown = page.locator('table a[data-status="unknown"]');
  test.skip((await unknown.count()) === 0, 'this dataset has no unknown cells');

  const cell = unknown.first();
  const key = await cell.getAttribute('data-cell');
  const researched = (await cell.getAttribute('data-researched')) === 'true';
  await expect(cell).toContainText(researched ? 'No statement found' : 'Not yet researched');

  await page.goto(`/${key}/`);
  const callout = page.getByTestId('unknown-callout');
  await expect(callout).toContainText(researched ? 'No official statement found' : 'Not yet researched');
  await expect(callout.getByRole('link', { name: /Report it/ })).toHaveAttribute('href', `/report/?cell=${key}`);
});

test('a cell deep link has its rule, source and share image', async ({ page, request }) => {
  await page.goto('/');

  // Prefer a cell that has a sourced rule; fall back to any cell.
  const sourced = page.locator('table a[data-cell]:not([data-status="unknown"])');
  const hasSourcedCell = (await sourced.count()) > 0;
  const cell = hasSourcedCell ? sourced.first() : page.locator('table a[data-cell]').first();
  const key = await cell.getAttribute('data-cell');
  expect(key).toMatch(/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/);

  const response = await page.goto(`/${key}/`);
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Can I use');
  await expect(page.getByTestId('disclaimer')).toBeVisible();
  await expect(page.getByText('Sign-in', { exact: true })).toBeVisible();

  if (hasSourcedCell) {
    // Every sourced cell is one click from its source.
    const sourceLink = page.locator('main blockquote + p a[href^="http"]').first();
    await expect(sourceLink).toBeVisible();
    await expect(page.locator('main blockquote').first()).not.toBeEmpty();
  }

  const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogImage).toMatch(new RegExp(`/og/cell/${key}\\.png$`));
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', ogImage!);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Can I use/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/${key}/$`));

  const image = await request.get(`/og/cell/${key}.png`);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
  expect((await image.body()).subarray(1, 4).toString()).toBe('PNG');
});
