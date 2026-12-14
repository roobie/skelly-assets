// Smokes the built showcase in headless Chromium: index.html renders model thumbnails with no off-origin requests
// (beyond Simple Analytics, which is aborted as a blocker would) and no page or console errors.
// Usage: node tools/showcase-smoke.mjs --site <dir>
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launchBrowser, serveSite } from './reviewSite.mjs';

const ANALYTICS_URL = 'https://scripts.simpleanalyticscdn.com/latest.js';

const { values } = parseArgs({ options: { site: { type: 'string', default: '_site' } } });
const site = resolve(values.site);
const server = await serveSite(site, join(site, 'built'));
const browser = await launchBrowser();

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  /** @type {string[]} */
  const pageErrors = [];
  /** @type {string[]} */
  const consoleErrors = [];
  /** @type {string[]} */
  const offOrigin = [];

  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.location().url === ANALYTICS_URL) return;
    consoleErrors.push(message.text());
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (
      url.startsWith(`${server.origin}/`) ||
      url === server.origin ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    )
      return route.continue();
    if (url === ANALYTICS_URL) return route.abort();
    offOrigin.push(url);
    return route.abort();
  });

  await page.goto(`${server.origin}/index.html`);
  await page.waitForFunction(
    () =>
      document.querySelector('.card.broken') !== null ||
      Array.from(document.querySelectorAll('.card canvas.thumb')).some(
        (canvas) => canvas instanceof HTMLCanvasElement && canvas.width > 1,
      ),
    undefined,
    { timeout: 60_000 },
  );

  const broken = await page.locator('.card.broken').count();
  const rendered = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('.card canvas.thumb')).filter(
        (canvas) => canvas instanceof HTMLCanvasElement && canvas.width > 1,
      ).length,
  );
  const revision = await page.evaluate(async () => (await import('three')).REVISION);

  assert.deepEqual(offOrigin, [], `off-origin requests: ${offOrigin.join(', ')}`);
  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join('; ')}`);
  assert.equal(broken, 0, `${broken} card(s) failed to render`);
  assert.ok(rendered > 0, 'at least one card thumbnail rendered');
  console.log(
    `showcase smoke: ${rendered} thumbnail(s) rendered with three r${revision}, no off-origin requests or errors`,
  );
} finally {
  await browser.close();
  server.close();
}
