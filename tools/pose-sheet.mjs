// @ts-check
// Draws the doll, bare or dressed, in poses as tiles of four views, so a pose file, a fixture or a wearable's fit in a
// pose can be reviewed without opening the page. The drawing is the posing page's own (site/pose.mjs): this builds the
// showcase from the tree and drives the page in headless Chromium.
// Usage: node tools/pose-sheet.mjs [--built built] [--out look/poses] [--size 384] [--views review] [--probe] [--skin]
//   [--focus bone] [--doll id] [--wear id,id] [--screenshot] [<pose> ...]
// A pose is a fixture's name (models/poses) or the path of a pose file; with none the doll stands at rest, drawn as the
// pose `rest`. `--doll` draws that doll of the dressing (models/dressing.libsonnet) rather than the player, whose rig
// the fixtures are written for; `--wear` dresses it in those wearables, each piece on the part its doll's `slots` map its
// segment to, and names any it has no place for with the reason. `--probe` runs the clearance probe and marks its findings, `--skin` runs the
// camera skin check, `--focus` frames the views on one bone and what hangs from it (a hand and its fingers), `--views
// eye` draws from the figure's own eyes beside the front three-quarter, `--screenshot` also saves the page with its
// controls, which show the player. Writes <out>/[<doll>-]<pose>[-<wear joined by +>].png, with --skin
// <out>/skin-[<doll>-]<pose>[-<wear>].png and with --screenshot <out>/ui-<pose>[-<wear>].png; prints one line per pose
// with the limits that held, the reach residuals, the grips, the clearance findings and the covered skin each view
// shows.
/** @import { posed } from '../site/pose.mjs' */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { countBy } from '../site/countBy.mjs';
import { buildSite, firstLineOf, launchBrowser, openPage, serveSite } from './reviewSite.mjs';

const repo = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    built: { type: 'string', default: join(repo, 'built') },
    out: { type: 'string', default: join(repo, 'look/poses') },
    size: { type: 'string', default: '384' },
    views: { type: 'string', default: 'review' },
    probe: { type: 'boolean', default: false },
    focus: { type: 'string' },
    skin: { type: 'boolean', default: false },
    doll: { type: 'string' },
    wear: { type: 'string', default: '' },
    screenshot: { type: 'boolean', default: false },
  },
});
if (values.doll !== undefined && values.screenshot) {
  console.error('pose-sheet: the page with its controls shows the player alone, so --screenshot takes no --doll');
  process.exit(2);
}
const built = resolve(values.built);
const out = resolve(values.out);
const wear = values.wear.split(',').filter(Boolean);
const size = Number(values.size);
const UI_VIEWPORT = { width: 1400, height: 900 };

/**
 * @param {string} path
 * @returns {unknown}
 */
const readPoseFile = (path) => JSON.parse(readFileSync(resolve(path), 'utf8'));
// A fixture by name, or a pose file read here so the page need not reach outside the site; the doll at rest when none.
/** @type {{ name: string; pose: unknown }[]} */
const poses =
  positionals.length === 0
    ? [{ name: 'rest', pose: undefined }]
    : positionals.map((given) =>
        given.endsWith('.json')
          ? { name: basename(given, '.json'), pose: readPoseFile(given) }
          : { name: given, pose: given },
      );
/**
 * @param {string} prefix
 * @param {string} name
 */
const fileName = (prefix, name) =>
  `${prefix}${values.doll ? `${values.doll}-` : ''}${name}${wear.length > 0 ? `-${wear.join('+')}` : ''}.png`;
/**
 * @param {string} path
 * @param {string} dataUrl
 */
const writePng = (path, dataUrl) => writeFileSync(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));

/** @param {readonly number[]} angles */
const list = (angles) => angles.map((a) => a.toFixed(1)).join('/');
/** @param {Pick<Awaited<ReturnType<typeof posed>>, 'report' | 'clearance' | 'skin'>} facts */
const describe = ({ report, clearance, skin }) =>
  [
    report.clamped.length === 0
      ? 'no limits held'
      : `held ${report.clamped.map(({ bone, asked, held }) => `${bone} ${list(asked)}->${list(held)}`).join(', ')}`,
    ...Object.entries(report.residuals).map(([id, left]) => `${id} reach residual ${(left * 1000).toFixed(3)} mm`),
    ...Object.entries(report.grips ?? {}).map(
      ([id, grip]) =>
        `${id} grip: ${Object.entries(grip)
          .map(
            ([digit, { touched, residual }]) =>
              `${digit} ${residual !== undefined ? `pinches ${(residual * 1000).toFixed(1)} mm off` : touched ? 'touches' : 'closed free'}`,
          )
          .join(', ')}`,
    ),
    ...(clearance
      ? [
          `clearance ${clearance.pokes.length} pokes (${countBy(clearance.pokes, 'bone')}) ${clearance.flush.length} flush (${countBy(clearance.flush, 'bone')}) ${clearance.sinks.length} sinks (${countBy(clearance.sinks, 'piece')}) ${clearance.seams.length} seams`,
        ]
      : []),
    ...(skin ? [`skin showing ${skin.views.map(({ name, showing }) => `${name} ${showing} px`).join(', ')}`] : []),
  ].join('; ');

const site = join(out, 'site');
buildSite(built, site);
mkdirSync(out, { recursive: true });
const server = await serveSite(site, built);
const browser = await launchBrowser();
let failed = 0;
try {
  const { page } = await openPage(browser, server.origin, 'pose.html', 'posed');
  for (const { name, pose } of poses) {
    try {
      const { png, ...facts } = await page.evaluate((asked) => window.posed(asked), {
        doll: values.doll,
        wear,
        pose,
        size,
        views: values.views,
        probe: values.probe,
        skin: values.skin,
        focus: values.focus,
      });
      writePng(join(out, fileName('', name)), png);
      if (facts.skin) writePng(join(out, fileName('skin-', name)), facts.skin.png);
      console.log(`${name}: ${describe(facts)}`);
    } catch (error) {
      failed++;
      console.log(`FAILED ${name}: ${firstLineOf(error)}`);
    }
  }
  if (values.screenshot) {
    for (const { name, pose } of poses) {
      const query = new URLSearchParams({ wear: wear.join(',') });
      if (typeof pose === 'string') query.set('pose', pose);
      try {
        const { page: ui } = await openPage(browser, server.origin, `pose.html?${query}`, 'showPose', {
          viewport: UI_VIEWPORT,
        });
        await ui.evaluate((asked) => window.showPose(asked), pose);
        await ui.screenshot({ path: join(out, fileName('ui-', name)) });
        await ui.close();
      } catch (error) {
        failed++;
        console.log(`FAILED ui ${name}: ${firstLineOf(error)}`);
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed === 0 ? `${poses.length} drawn -> ${out}` : `${failed} failed -> ${out}`);
if (failed > 0) process.exitCode = 1;
