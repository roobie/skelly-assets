// @ts-check
// Sweeps every wearable whose pieces ride the doll's bones through every pose fixture, running the clearance probe
// (site/clearance.mjs) and the camera skin check (site/skin.mjs) on each, so a fit is checked on the whole wardrobe at
// once and ranked by how much body shows. The drawing and the checks are the posing page's own (site/pose.mjs), driven
// in headless Chromium as tools/pose-sheet.mjs drives it. Why the checks classify rather than forgive is in
// docs/decisions/0011-clearance-classified.md.
// Usage: node tools/clearance-sweep.mjs [--built built] [--out look/sweep] [--size 384] [--views review]
//   [--wear id,id] [<pose> ...]
// Poses are fixture names (models/poses), all of them by default; `--wear` limits the sweep to those wearables.
// Writes <out>/report.json, the findings of every wearable in every pose ranked by the covered skin that shows, and for
// each wearable and pose with a finding <out>/<wear>-<pose>.png, the tile with the probe's marks, and
// <out>/<wear>-<pose>-skin.png, the skin check's masks; prints the ranking.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { PlayerRig } from '../site/pose.mjs' */
/** @import { ShowcaseModel } from '../site/render.mjs' */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { COINCIDENT, PITCH } from '../site/clearance.mjs';
import { makeBuildDir } from './buildDir.mjs';
import { buildSite, firstLineOf, launchBrowser, openPage, serveSite } from './reviewSite.mjs';

const repo = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    built: { type: 'string', default: join(repo, 'built') },
    out: { type: 'string', default: join(repo, 'look/sweep') },
    size: { type: 'string', default: '384' },
    views: { type: 'string', default: 'review' },
    wear: { type: 'string', default: '' },
  },
});
const built = resolve(values.built);
const out = resolve(values.out);
const size = Number(values.size);
const fixtures = readdirSync(join(repo, 'models/poses'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => basename(name, '.json'))
  .sort();
const poses = positionals.length > 0 ? positionals : fixtures;

// The site is built aside, so the output folder holds only the report and the pictures.
const site = makeBuildDir('clearance-sweep');
process.on('exit', () => rmSync(site, { recursive: true, force: true }));
buildSite(built, site);
/** @param {string} file */
const readSite = (file) => readFileSync(join(site, file), 'utf8');

// A wearable whose worn sites, past the doll's own, include a piece bound to a doll part rides the doll's bones; one
// placed whole moves with nothing, so no pose changes its fit.
/** @type {PlayerRig} */
const rig = JSON.parse(readSite('rig.json'));
/** @type {{ models: ShowcaseModel[] }} */
const { models } = JSON.parse(readSite('models.json'));
const wearables = models.flatMap(({ id, worn }) => (worn ? [{ id, worn }] : []));
/** @param {{ worn: (typeof wearables)[number]['worn'] }} wearable */
const rides = ({ worn }) => worn.slice(rig.doll.length).some((site) => site.part);
const asked = values.wear.split(',').filter(Boolean);
for (const id of asked)
  if (!wearables.some((model) => model.id === id))
    throw new Error(`clearance-sweep: ${id} is no wearable of the built tree`);
const chosen = wearables.filter((model) => asked.length === 0 || asked.includes(model.id));
const swept = chosen.filter(rides).map(({ id }) => id);
const placedWhole = chosen.filter((model) => !rides(model)).map(({ id }) => id);

/** @param {number} metres */
const millimetres = (metres) => Math.round(metres * 1e4) / 10;
/** @param {Vec3} point */
const at = (point) => point.map(millimetres);
// Findings of one kind grouped by what `identify` says they share, each group with its count and its deepest point.
/**
 * @template {Record<string, string>} Identity
 * @template {{ point: Vec3; depth?: number }} Finding
 * @param {readonly Finding[]} findings
 * @param {(finding: Finding) => Identity} identify
 */
const grouped = (findings, identify) => {
  /** @type {Map<string, Finding[]>} */
  const groups = new Map();
  for (const finding of findings) {
    const key = Object.values(identify(finding)).join('|');
    const group = groups.get(key);
    if (group) group.push(finding);
    else groups.set(key, [finding]);
  }
  return [...groups.values()]
    .map((group) => {
      const worst = group.reduce((a, b) => ((b.depth ?? 0) > (a.depth ?? 0) ? b : a));
      return {
        ...identify(worst),
        count: group.length,
        ...(worst.depth === undefined ? {} : { worstMm: millimetres(worst.depth) }),
        atMm: at(worst.point),
      };
    })
    .sort((a, b) => (b.worstMm ?? 0) - (a.worstMm ?? 0) || b.count - a.count);
};
/** @param {readonly { worstMm?: number }[]} groups */
const worstOf = (groups) => Math.max(0, ...groups.map(({ worstMm }) => worstMm ?? 0));

/**
 * @param {string} path
 * @param {string} dataUrl
 */
const writePng = (path, dataUrl) => writeFileSync(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));

mkdirSync(out, { recursive: true });
const server = await serveSite(site, built);
const browser = await launchBrowser();
const results = [];
let failed = 0;
try {
  const { page } = await openPage(browser, server.origin, 'pose.html', 'posed');
  for (const wear of swept) {
    for (const pose of poses) {
      try {
        const { png, pieces, clearance, skin } = await page.evaluate((request) => window.posed(request), {
          wear: [wear],
          pose,
          size,
          views: values.views,
          probe: true,
          skin: true,
        });
        if (!clearance || !skin)
          throw new Error('the posing page gave no clearance probe or skin check it was asked for');
        const result = {
          wear,
          pose,
          pieces: [...new Set(pieces.map(({ piece }) => piece))],
          showingPx: skin.views.reduce((sum, { showing }) => sum + showing, 0),
          skinPx: Object.fromEntries(skin.views.map(({ name, showing }) => [name, showing])),
          pokes: grouped(clearance.pokes, ({ bone, piece }) => ({ bone, piece })),
          flush: grouped(clearance.flush, ({ bone, piece }) => ({ bone, piece })),
          sinks: grouped(clearance.sinks, ({ piece, into }) => ({ piece, into })),
          seams: clearance.seams.length,
        };
        const found = result.showingPx + clearance.pokes.length + clearance.flush.length + clearance.sinks.length > 0;
        const tile = `${wear}-${pose}.png`;
        const masks = `${wear}-${pose}-skin.png`;
        if (found) {
          writePng(join(out, tile), png);
          writePng(join(out, masks), skin.png);
        }
        results.push(found ? { ...result, images: [tile, masks] } : result);
        console.log(
          `${wear} ${pose}: ${result.showingPx} px showing, ${clearance.pokes.length} pokes (worst ${worstOf(result.pokes)} mm), ${clearance.flush.length} flush, ${clearance.sinks.length} sinks (worst ${worstOf(result.sinks)} mm), ${result.seams} seams`,
        );
      } catch (error) {
        failed++;
        console.log(`FAILED ${wear} ${pose}: ${firstLineOf(error)}`);
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}

const ranked = results.toSorted((a, b) => b.showingPx - a.showingPx || worstOf(b.pokes) - worstOf(a.pokes));
writeFileSync(
  join(out, 'report.json'),
  `${JSON.stringify(
    {
      coincidentMetres: COINCIDENT,
      pitchMetres: PITCH,
      views: values.views,
      size,
      poses,
      ranked,
      placedWhole,
    },
    null,
    1,
  )}\n`,
);
console.log('\nranked by covered skin showing:');
for (const { wear, pose, showingPx, pokes, flush } of ranked) {
  const where = pokes
    .slice(0, 3)
    .map(({ bone, piece, worstMm }) => `${bone} out of ${piece} ${worstMm} mm`)
    .join(', ');
  console.log(
    `  ${showingPx} px  ${wear} ${pose}${where ? `: ${where}` : ''}${flush.length ? `; flush on ${flush.map(({ bone }) => bone).join(', ')}` : ''}`,
  );
}
console.log(
  `${results.length} swept, ${placedWhole.length} placed whole and not probed${failed ? `, ${failed} failed` : ''} -> ${out}`,
);
if (failed > 0) process.exitCode = 1;
