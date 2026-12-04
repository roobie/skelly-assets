// @ts-check
// A failed JSON open must be visible: the issues button goes to an error state, the message is reachable in
// the overlay, and the last good model stays displayed.
/** @import { Download, Locator } from 'playwright' */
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

/**
 * What a locator's element holds as text.
 * @param {Locator} locator
 */
const textOf = async (locator) => {
  const text = await locator.textContent();
  if (text === null) throw new Error(`${locator} is no element with text`);
  return text;
};

/**
 * The design a design file's text holds, as the tool loads it.
 * @param {string} text
 */
const designOf = (text) => {
  const loaded = loadGunDesign(text);
  if (!loaded.ok) throw new Error(`the design does not load: ${loaded.error.code}: ${loaded.error.message}`);
  return loaded.design;
};

const server = await createServer({ root: gungen, server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const url = originOf(server.httpServer);
const browser = await launchChromium(['--no-sandbox']);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${url}/?fixture=archetype-ar`);
  await page.waitForSelector('#param-panel .param-part');

  const button = page.locator('#issues-btn');
  const overlay = page.locator('#issues-overlay');
  assert.match((await textOf(button)).trim(), /^Issues: \d+$/);
  assert(await overlay.isHidden());
  const cardsBefore = await page.locator('#param-panel .param-part').count();

  await page.locator('#file').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await page.waitForFunction(() => (document.querySelector('#issues-notice')?.textContent?.length ?? 0) > 0);

  assert.match(await textOf(button), /^\s*✖/);
  assert(await overlay.isVisible(), 'overlay opens on the error');
  assert((await textOf(page.locator('#issues-notice'))).length > 0);
  assert.equal(await page.locator('#param-panel .param-part').count(), cardsBefore, 'last good model stays displayed');

  // A later good load clears the error state.
  await page.keyboard.press('Escape');
  await page.locator('#next-seed').click();
  await page.waitForFunction(
    () => document.querySelector('#issues-btn')?.textContent?.trim().startsWith('✖') === false,
  );
  assert.equal(await textOf(page.locator('#issues-notice')), '');

  // Keyboard: Enter on the button moves focus into the overlay; Escape returns it.
  await button.focus();
  await page.keyboard.press('Enter');
  assert(await overlay.isVisible());
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'issues-overlay');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'issues-btn');
  // Keep authoring persistence and the domain views in this existing smoke flow.
  const { calibre } = designOf(readFileSync(resolve(DESIGNS, 'archetype-ar.json'), 'utf8'));
  assert(calibre !== undefined, 'the archetype names its cartridge');
  await page.goto(`${url}/?design=archetype-ar&ammo=${encodeURIComponent(calibre)}`);
  await page.waitForSelector('#param-panel select[aria-label$="part item"]');
  assert(await page.locator('#ammo-info').isVisible(), 'cartridge preview is present');
  assert(await page.locator('#cycle-controls').isVisible(), 'gun cycle adapter is present');
  const cycleBefore = await textOf(page.locator('#cycle-readout'));
  await page.locator('#cycle-scrub').evaluate((input) => {
    if (!(input instanceof HTMLInputElement)) throw new Error('#cycle-scrub is no input');
    input.value = String(Number(input.max) / 2);
    input.dispatchEvent(new Event('input'));
  });
  assert.notEqual(await textOf(page.locator('#cycle-readout')), cycleBefore);

  const selected = page.locator('select[aria-label$="part item"]').first();
  const pickerLabel = await selected.getAttribute('aria-label');
  assert(pickerLabel, 'the part item picker is labelled');
  const itemId = await selected.inputValue();
  assert(itemId, 'loaded design has an authored item selection');
  const picker = page.getByLabel(pickerLabel, { exact: true });
  const card = page.locator('.param-part').filter({ has: picker });
  await card.locator('.param-values button:not(.active)').first().click();
  assert.equal(await picker.inputValue(), '', 'construction edits detach item identity');
  await picker.selectOption(itemId);
  assert.equal(await picker.inputValue(), itemId, 'catalogue picker restores canonical construction');
  await card.locator('.param-head .lock-toggle').first().click();

  /** @param {Download} download */
  const readDownload = async (download) => {
    const stream = await download.createReadStream();
    /** @type {Buffer[]} */
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  const saving = page.waitForEvent('download');
  await page.locator('#save').click();
  const saved = await readDownload(await saving);
  const persisted = designOf(saved.toString());
  const partId = pickerLabel.slice(0, -' part item'.length);
  assert.equal(persisted.items?.[partId], itemId);
  assert(
    Object.values(persisted.locks.params).some((names) => names.length > 0),
    'deliberate edit is saved',
  );
  await page.locator('#file').setInputFiles({ name: 'saved-design.json', mimeType: 'application/json', buffer: saved });
  await page.waitForFunction(() => {
    const option = document.querySelector('#fixture option:checked');
    return option instanceof HTMLOptionElement && option.value === '';
  });
  assert.equal(await picker.inputValue(), itemId, 'reload preserves catalogue selection');
  assert(
    (await card.locator('.param-head .lock-toggle[aria-pressed="true"]').count()) > 0,
    'reload preserves the edit',
  );
  const exporting = page.waitForEvent('download');
  await page.locator('#export').click();
  const glb = await readDownload(await exporting);
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(8), glb.length);
  assert.equal(errors.length, 0, errors.join('; '));
  console.log('PASS: failed open is visible on the issues button and in the overlay; last good model kept');
} finally {
  await browser.close();
  await server.close();
}
