// Smokes the built showcase in headless Chromium: index.html renders model thumbnails, look.html draws its landing
// tiles and pose.html starts, with no off-origin requests (beyond Simple Analytics, which is aborted as a blocker
// would) and no page or console errors. The three pages load three.js through the import map the build writes, so
// each is opened, and each finishes starting before the browser closes.
// Usage: node tools/showcase-smoke.mjs --site <dir>
/** @import { Page } from 'playwright' */
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ANALYTICS_URL } from '../site/analytics.mjs';
import { launchBrowser, serveSite, waitForApi } from './reviewSite.mjs';

const TIMEOUT = 60_000;

const { values } = parseArgs({ options: { site: { type: 'string', default: '_site' } } });
const site = resolve(values.site);
const server = await serveSite(site, join(site, 'built'));
const browser = await launchBrowser();

/**
 * Opens `file` of the served site and waits on `ready`, failing at the first page error, console error or off-origin
 * request. Returns the page and what went wrong on it since, for the caller to assert none.
 * @param {string} file
 * @param {(page: Page) => Promise<unknown>} ready
 */
async function openGuarded(file, ready) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  /** @type {string[]} */
  const problems = [];
  /** @type {(error: Error) => void} */
  let triggerFail = () => {};
  /** @type {Promise<never>} */
  const failFast = new Promise((_, reject) => {
    triggerFail = reject;
  });
  failFast.catch(() => {});
  /** @param {string} problem */
  const fail = (problem) => {
    problems.push(problem);
    triggerFail(new Error(`${file}: ${problem}`));
  };

  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const loc = message.location().url;
    if (loc === ANALYTICS_URL) return;
    fail(`console error: ${loc ? `${message.text()} (${loc})` : message.text()}`);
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
    fail(`off-origin request: ${url}`);
    return route.abort().catch(() => {});
  });

  const loaded = (async () => {
    await page.goto(`${server.origin}/${file}`);
    await ready(page);
  })();
  loaded.catch(() => {});
  await Promise.race([loaded, failFast]);
  return { page, problems };
}

try {
  const index = await openGuarded('index.html', (page) =>
    page.waitForFunction(
      () =>
        document.querySelector('.notice') !== null ||
        document.querySelector('.card.broken') !== null ||
        Array.from(document.querySelectorAll('.card canvas.thumb')).some(
          (canvas) => canvas instanceof HTMLCanvasElement && canvas.width > 1,
        ),
      undefined,
      { timeout: TIMEOUT },
    ),
  );
  const notice = await index.page.evaluate(() => document.querySelector('.notice')?.textContent?.trim() ?? '');
  const broken = await index.page.locator('.card.broken').count();
  const rendered = await index.page.evaluate(
    () =>
      Array.from(document.querySelectorAll('.card canvas.thumb')).filter(
        (canvas) => canvas instanceof HTMLCanvasElement && canvas.width > 1,
      ).length,
  );
  const revision = await index.page.evaluate(async () => (await import('three')).REVISION);
  // The look page has started once its picker is up and each landing tile is drawn or captioned with why it is not.
  const look = await openGuarded('look.html', (page) =>
    page.waitForFunction(
      () => {
        const figures = Array.from(document.querySelectorAll('#content figure'));
        return (
          document.querySelector('#content .combo') !== null &&
          figures.length > 0 &&
          figures.every((figure) => figure.querySelector('img') !== null || figure.textContent?.includes(': '))
        );
      },
      undefined,
      { timeout: TIMEOUT },
    ),
  );
  const undrawn = await look.page.evaluate(() =>
    Array.from(document.querySelectorAll('#content figure'))
      .filter((figure) => figure.querySelector('img') === null)
      .map((figure) => figure.textContent ?? ''),
  );
  const drawn = await look.page.locator('#content figure img').count();
  // The pose page has started once startPage has posed the doll and published showPose (tools/pose-sheet.mjs).
  const pose = await openGuarded('pose.html', (page) => waitForApi(page, 'showPose', TIMEOUT));

  for (const [file, { problems }] of Object.entries({ 'index.html': index, 'look.html': look, 'pose.html': pose }))
    assert.deepEqual(problems, [], `${file}: ${problems.join('; ')}`);
  assert.equal(notice, '', `showcase notice: ${notice}`);
  assert.equal(broken, 0, `${broken} card(s) failed to render`);
  assert.ok(rendered > 0, 'at least one card thumbnail rendered');
  assert.deepEqual(undrawn, [], `look.html tiles not drawn: ${undrawn.join('; ')}`);
  console.log(
    `showcase smoke: ${rendered} thumbnail(s) rendered with three r${revision}, ${drawn} look tile(s) drawn, ` +
      'pose.html started, no off-origin requests or errors',
  );
} finally {
  await browser.close();
  server.close();
}
