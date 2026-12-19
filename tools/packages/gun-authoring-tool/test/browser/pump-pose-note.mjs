// @ts-check
// Actual DOM regression: identity-only pump renames must not hide the at-rest validation/export warning.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { originOf } from '../../../../reviewSite.mjs';
import { DESIGNS } from '../../src/cli/content.ts';
import { loadGunDesign } from '../../src/gun/designLoader.ts';
import { launchChromium } from '../chromium.mjs';

const gungen = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** @type {Readonly<Record<string, string>>} */
const RENAMES = { receiver: 'housing', 'bolt-carrier': 'slide', forend: 'pump-grip' };
/** @param {string} id */
const rename = (id) => RENAMES[id] ?? id;
/** @param {string} value */
const endpoint = (value) =>
  value
    .split('.')
    .map((part, index) => (index === 0 ? rename(part) : part))
    .join('.');
const pump = loadGunDesign(readFileSync(resolve(DESIGNS, 'archetype-pump-shotgun.json'), 'utf8'));
if (!pump.ok) throw new Error(`the pump design does not load: ${pump.error.code}: ${pump.error.message}`);
const original = pump.design.assembly;
const assembly = {
  ...original,
  name: 'Renamed pump pose regression',
  root: rename(original.root),
  parts: Object.fromEntries(Object.entries(original.parts).map(([id, part]) => [rename(id), part])),
  connections: original.connections.map((connection) => ({
    ...connection,
    from: endpoint(connection.from),
    to: endpoint(connection.to),
  })),
};
const server = await createServer({ root: gungen, server: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  await server.listen();
  browser = await launchChromium([
    '--no-sandbox',
    '--enable-webgl',
    '--use-gl=swiftshader',
    '--enable-unsafe-swiftshader',
  ]);
  const page = await browser.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${originOf(server.httpServer)}/?design=archetype-pump-shotgun&pose=action-open`);
  await page.waitForFunction(() => document.querySelector('#status')?.textContent?.includes('PASS'));
  assert.equal(await page.locator('#status [data-pose-warning]').count(), 1, 'canonical pump control');
  await page.locator('#file').setInputFiles({
    name: 'renamed-pump.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(assembly)),
  });
  // Wait for the renamed assembly's actual parameter cards, not the previous model's PASS status.
  await page.waitForFunction(() => document.querySelector('#param-panel')?.textContent?.includes('pump-grip'));
  const status = await page.locator('#status').innerText();
  const poseWarning = await page.locator('#status [data-pose-warning]').count();
  console.log(JSON.stringify({ status, poseWarning, errors }));
  assert.match(status, /^PASS/);
  assert.equal(poseWarning, 1, 'renamed pump must retain a pose indication');
  assert.deepEqual(errors, []);
  console.log('PASS: actual pump pose indication survives receiver/carrier/forend identity-only renames');
} finally {
  await browser?.close();
  await server.close();
}
