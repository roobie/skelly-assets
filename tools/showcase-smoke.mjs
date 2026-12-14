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

  /** @type {(error: Error) => void} */
  let triggerFail = () => {};
  /** @type {Promise<never>} */
  const failFast = new Promise((_, reject) => {
    triggerFail = reject;
  });
  failFast.catch(() => {});

  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
    triggerFail(new Error(`page error: ${error.message}`));
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const loc = message.location().url;
    if (loc === ANALYTICS_URL) return;
    const detail = loc ? `${message.text()} (${loc})` : message.text();
    consoleErrors.push(detail);
    triggerFail(new Error(`console error: ${detail}`));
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
    triggerFail(new Error(`off-origin request: ${url}`));
    return route.abort().catch(() => {});
  });

  const ready = (async () => {
    await page.goto(`${server.origin}/index.html`);
    await page.waitForFunction(
      () =>
        document.querySelector('.notice') !== null ||
        document.querySelector('.card.broken') !== null ||
        Array.from(document.querySelectorAll('.card canvas.thumb')).some(
          (canvas) => canvas instanceof HTMLCanvasElement && canvas.width > 1,
        ),
      undefined,
      { timeout: 60_000 },
    );
  })();
  ready.catch(() => {});
  await Promise.race([ready, failFast]);

  const notice = await page.evaluate(() => document.querySelector('.notice')?.textContent?.trim() ?? '');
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
  assert.equal(notice, '', `showcase notice: ${notice}`);
  assert.equal(broken, 0, `${broken} card(s) failed to render`);
  assert.ok(rendered > 0, 'at least one card thumbnail rendered');
  console.log(
    `showcase smoke: ${rendered} thumbnail(s) rendered with three r${revision}, no off-origin requests or errors`,
  );
} finally {
  await browser.close();
  server.close();
}
