// The camera skin check (site/skin.mjs) drawn in headless Chromium, so it runs only on demand: ASSETS_SWEEPS=1, as the
// manual slow-tests workflow sets it. The page is the site's own modules served as built, since the build is what puts
// the modules from tools/ beside them and makes the TypeScript they import loadable; the tree they are built over is
// empty, as the page draws only boxes of its own. three.js comes from the built site's vendored copy through its import map.
/** @import { Browser, Page } from 'playwright' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { makeBuildDir } from '../buildDir.mjs';
import { buildManifest, MANIFEST, manifestJson, readCredits } from '../manifest.mjs';
import { buildSite, launchBrowser, serveSite } from '../reviewSite.mjs';

const skip = process.env.ASSETS_SWEEPS ? false : 'draws in a browser: set ASSETS_SWEEPS=1';

/** @type {string | undefined} */
let dir;
/** @type {Awaited<ReturnType<typeof serveSite>> | undefined} */
let server;
/** @type {Browser | undefined} */
let browser;
/** @type {Page | undefined} */
let page;

/** The page the `before` hook opened; the tests run only when it did. */
function openedPage() {
  if (page === undefined) throw new Error('the skin check page was not opened');
  return page;
}
before(async () => {
  if (skip) return;
  dir = makeBuildDir('skin-check');
  const built = join(dir, 'built');
  const site = join(dir, 'site');
  mkdirSync(built);
  const repo = resolve(import.meta.dirname, '../..');
  writeFileSync(
    join(built, MANIFEST),
    manifestJson(buildManifest({ models: [], files: [], credit: readCredits(repo) })),
  );
  buildSite(built, site);
  // The built page's import map is the one that points the motion package's TypeScript at its stripped copy.
  const importMapTag = readFileSync(join(site, 'pose.html'), 'utf8').match(
    /<script type="importmap">[\s\S]*?<\/script>/,
  );
  assert.ok(importMapTag, 'the built pose.html carries an import map for the page to reuse');
  const [importMap] = importMapTag;
  server = await serveSite(site, built);
  browser = await launchBrowser();
  page = await browser.newPage();
  await page.route(`${server.origin}/skin-check.html`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head>${importMap}</head><body></body></html>`,
    }),
  );
  await page.goto(`${server.origin}/skin-check.html`);
});
after(async () => {
  await browser?.close();
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

// The covered skin showing in each review view of an arm in a sleeve `width` wide; the arm is 0.1 m thick, as in
// tools/test/clearance.test.mjs.
/** @param {number} width */
const showing = (width) =>
  openedPage().evaluate(async (sleeveWidth) => {
    const THREE = await import('three');
    // These run in the page, where the modules are the served site's URLs; a variable keeps them from resolving as
    // repo paths, and the annotation is a read typed by the module the page serves, as an annotated JSON.parse is.
    const clearanceUrl = '/clearance.mjs';
    const skinUrl = '/skin.mjs';
    /** @type {typeof import('../../site/clearance.mjs')} */
    const { coveredSurface } = await import(clearanceUrl);
    /** @type {typeof import('../../site/skin.mjs')} */
    const { addCoveredSkin, skinCheck } = await import(skinUrl);
    /**
     * @param {Vec3} size
     * @param {Vec3} centre
     */
    const boxMesh = ([w, h, d], centre) => {
      const positions = [];
      for (const z of [-d / 2, d / 2])
        for (const y of [-h / 2, h / 2])
          for (const x of [-w / 2, w / 2]) positions.push(x + centre[0], y + centre[1], z + centre[2]);
      const indices = [
        0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
      ];
      return { positions, indices };
    };
    /** @type {Parameters<typeof coveredSurface>[0]} */
    const rig = { bones: [{ id: 'arm', parent: null, head: [0, 0, 0], tail: [0, -0.3, 0] }] };
    const rest = {
      body: [{ bone: 'arm', mesh: boxMesh([0.1, 0.3, 0.1], [0, -0.15, 0]) }],
      pieces: [{ piece: 'sleeve', bone: 'arm', mesh: boxMesh([sleeveWidth, 0.2, sleeveWidth], [0, -0.15, 0]) }],
    };
    const joint = new THREE.Group();
    for (const { mesh } of [...rest.body, ...rest.pieces]) {
      const geometry = new THREE.BufferGeometry()
        .setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3))
        .setIndex(mesh.indices);
      joint.add(new THREE.Mesh(geometry));
    }
    addCoveredSkin({ bones: new Map([['arm', { joint }]]) }, coveredSurface(rig, rest, { whole: true }));
    return skinCheck(joint, 128, 'review').views.map(({ showing }) => showing);
  }, width);

test('an arm a sleeve encloses shows no covered skin from any view', { skip }, async () => {
  assert.ok((await showing(0.12)).every((pixels) => pixels === 0));
});

test('an arm poking out of a sleeve too narrow for it shows covered skin', { skip }, async () => {
  assert.ok((await showing(0.099)).some((pixels) => pixels > 0));
});

test("an arm whose faces lie on its sleeve's shows covered skin, as the tie draws", { skip }, async () => {
  assert.ok((await showing(0.1)).some((pixels) => pixels > 0));
});

test('a covered surface on a bone the figure lacks is refused', { skip }, async () => {
  const message = await openedPage().evaluate(async () => {
    const skinUrl = '/skin.mjs';
    /** @type {typeof import('../../site/skin.mjs')} */
    const { addCoveredSkin } = await import(skinUrl);
    /** @type {Parameters<typeof addCoveredSkin>[1]} */
    const surface = [
      {
        bone: 'arm',
        samples: [
          {
            corners: [
              [0, 0, 0],
              [1, 0, 0],
              [0, 1, 0],
            ],
            point: [1 / 3, 1 / 3, 0],
            normal: [0, 0, 1],
            region: undefined,
            cover: 1,
            whole: true,
          },
        ],
      },
    ];
    try {
      addCoveredSkin({ bones: new Map() }, surface);
      return 'no refusal';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  assert.equal(message, 'the figure has no bone arm for its covered skin to ride');
});
