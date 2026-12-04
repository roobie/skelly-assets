// @ts-check
// Builds the showcase site into _site/: the page, the models of a built tree and a models.json that lists them with
// their category, tags, keywords, printed label, sidecar, mass and smooth copy, and the components a model comes apart into
// (tools/components.mjs), the vehicles the tree places with their mass and the assemblies the kits build with the model
// at each of their sites, the sites that dress each wearable on the doll, and the vocabulary's meanings for the page's
// labels (models/taxonomy.json), and a sounds.json of the tree's sound rows with each take's file. It serves the tool pages site/tools.json lists and links them from the index.
// Usage: node site/build.mjs [--built dir] [--no-tree] [--require-viewers] [--analytics] [--history file] [outDir]; the tree defaults to built/. --no-tree
// leaves the tree's unchanged files out, for a local server that reads them from the tree itself (tools/model-sheet.mjs).
// --require-viewers fails on an unbuilt viewer, so a deploy never drops one. --analytics adds the visit counter to every
// page the site serves, viewers included (site/analytics.mjs), for the Pages deploy only; the footer it adds names the
// version the build renders (site/version.mjs). No dependencies; the page loads
// three.js from a CDN. The models are the GLB models the tree's manifest.json names (tools/manifest.mjs), at their
// pack paths. --history names the latest release's model-history.json (tools/model-history.mjs), against which each model
// shows the release that introduced it, the one that last changed it and whether this build differs; without it the
// models show no versions.
/** @import { Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { PlacementSite, VehiclePlacements } from '../tools/placements.mjs' */
/** @import { SeededBody } from '../tools/actorCompose.mjs' */
/** @import { NeutralModel } from '../tools/packages/thing-core/src/schema.ts' */
/** @import { BuiltClips } from '../tools/plainClips.mjs' */
/** @import { Sequence } from './pose.mjs' */
/** @import { Sidecar } from '../tools/wields.mjs' */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import showcasePaint from '../models/showcase-paint.json' with { type: 'json' };
import { ASSEMBLY_SUFFIX, readAssemblies } from '../tools/assemblies.mjs';
import { formOf, modelComponents } from '../tools/components.mjs';
import { dollRig } from '../tools/dollRig.mjs';
import { dollDressing, dollDressings, isWearable, modelBox, PLAYER, wornRefusal, wornSites } from '../tools/dress.mjs';
import { readDoll, readDressing } from '../tools/dressingFiles.mjs';
import { isObject } from '../tools/facetTerms.mjs';
import { outputPath, readMobRows } from '../tools/layout.mjs';
import { MANIFEST } from '../tools/manifest.mjs';
import { hashModels, readHistory, readManifest, standings, vehicleStanding } from '../tools/model-history.mjs';
import { perAxis } from '../tools/packages/construct/src/foundation/math.ts';
import { mat3ToQuat } from '../tools/packages/mobgen/src/core/math.ts';
import { plainClips } from '../tools/plainClips.mjs';
import { pressCheckClip, readPressCheck } from '../tools/press-check.mjs';
import { farSlot, readStowage, stowedPose } from '../tools/stowage.mjs';
import { VOCABULARY } from '../tools/taxonomy.mjs';
import { lookup } from '../tools/wieldBake.mjs';
import { readWields, wieldSequences } from '../tools/wields.mjs';
import { addAnalytics } from './analytics.mjs';
import { MIRRORED_AXIS } from './modelFrame.mjs';
import { NAV_MARK, readTools, SITE_FILES, TOOLS_FILES, toolLinks, unlinkedTools, viewerDist } from './tools.mjs';
import { REPOSITORY, readVersion, versionHtml } from './version.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    built: { type: 'string', default: join(root, 'built') },
    'no-tree': { type: 'boolean', default: false },
    'require-viewers': { type: 'boolean', default: false },
    analytics: { type: 'boolean', default: false },
    history: { type: 'string' },
  },
});
const out = resolve(root, positionals[0] ?? '_site');
const built = resolve(values.built);
const POSES = 'models/poses';

// The tree's own files are read as the build wrote them, by annotation: a model's sidecar, a cut index, a vehicle's
// placements and the clips and body of an actor.
/** @typedef {Sidecar & Pick<NeutralModel, 'file' | 'motion' | 'paintable'>} ModelSidecar What of a model's sidecar the showcase lists. */
/** @typedef {{ sidecar: string } & Pick<ModelSidecar, 'paintable' | 'motion'> & Pick<NonNullable<Sidecar['gun']>, 'action' | 'moving'>} ListedSidecar A sidecar as models.json lists it. */
/** @typedef {Readonly<Record<string, Readonly<Record<string, readonly { model: Pick<ModelSidecar, 'file' | 'paintable'> }[]>>>>} CutIndex Each cut point's parts by mob type and bone. */

const manifest = readManifest(join(built, MANIFEST));
// A walk clip states its stride in metres; the viewer paces it by the authored walk speed of the row that baked it.
const walkSpeeds = new Map(
  readMobRows(root).map(/** @returns {[string, number]} */ (row) => [`${row.pack}/${row.clips}`, row.walk_speed]),
);
/** @param {string} clips */
const walkSpeedOf = (clips) => {
  const speed = walkSpeeds.get(clips);
  if (speed === undefined || !(speed > 0))
    throw new Error(`${clips}: no models/mobs.json row with a positive walk_speed`);
  return speed;
};
// Each model's sidecar, keyed by the model file it names, with the motion the sidecar declares for a part that moves and
// the action of a gun and its parts that move outside the action, whose parts each carry a motion of their own.
const sidecars = new Map(
  Object.entries(manifest.packs).flatMap(([pack, { files }]) =>
    files
      .filter((f) => f.endsWith('.model.json'))
      .map(
        /** @returns {[string, ListedSidecar]} */ (f) => {
          /** @type {ModelSidecar} */
          const { file, motion, gun, paintable } = JSON.parse(readFileSync(join(built, pack, f), 'utf8'));
          return [
            `${pack}/${file}`,
            {
              sidecar: `${pack}/${f}`,
              ...(paintable ? { paintable } : {}),
              ...(motion ? { motion } : {}),
              ...(gun?.action ? { action: gun.action } : {}),
              ...(gun?.moving ? { moving: gun.moving } : {}),
            },
          ];
        },
      ),
  ),
);
// Cut-part sidecars live inside their pack's shared index, not as .model.json files.
/** @type {Map<string, string>} */
const cutIndexes = new Map();
for (const { pack, cut } of manifest.models) if (cut) cutIndexes.set(`${pack}/${cut.index}`, pack);
for (const [index, pack] of cutIndexes) {
  /** @type {CutIndex} */
  const types = JSON.parse(readFileSync(join(built, index), 'utf8'));
  for (const cuts of Object.values(types))
    for (const parts of Object.values(cuts))
      for (const { model } of parts)
        sidecars.set(`${pack}/${model.file}`, {
          sidecar: index,
          ...(model.paintable ? { paintable: model.paintable } : {}),
        });
}
const models = manifest.models
  .filter(({ path }) => path.endsWith('.glb'))
  .map(
    ({
      id,
      title,
      pack,
      path,
      smooth,
      category,
      tags,
      keywords,
      label,
      clips,
      body,
      covers,
      soleLift,
      massKg,
      volumeM3,
    }) => ({
      id,
      title,
      smooth: smooth && outputPath(smooth.pack, smooth.path),
      category: category ?? null,
      label: label ?? null,
      tags: tags ?? {},
      keywords: keywords ?? [],
      file: `${pack}/${path}`,
      clips: clips === undefined ? null : `${pack}/${clips}`,
      body: body === undefined ? null : `${pack}/${body}`,
      covers,
      soleLift,
      massKg,
      volumeM3,
    }),
  )
  .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.file < b.file ? -1 : a.file > b.file ? 1 : 0))
  .map(
    ({
      id,
      title,
      file,
      smooth,
      category,
      tags,
      keywords,
      label,
      clips,
      body,
      covers,
      soleLift,
      massKg,
      volumeM3,
    }) => ({
      id,
      title,
      file,
      bytes: statSync(join(built, file)).size,
      ...(smooth ? { smooth: { file: smooth, bytes: statSync(join(built, smooth)).size } } : {}),
      category,
      tags,
      keywords,
      label,
      clips,
      body,
      ...(clips ? { walkSpeed: walkSpeedOf(clips) } : {}),
      ...(covers ? { covers } : {}),
      ...(soleLift === undefined ? {} : { soleLift }),
      ...sidecars.get(file),
      ...(massKg === undefined ? {} : { massKg, volumeM3 }),
    }),
  );

// One area's finish as the browser repaints with it: the manifest's material for that finish, as a game reads it.
/** @param {string} finish */
const paintOf = (finish) => {
  const finished = Object.hasOwn(manifest.finishes, finish) ? manifest.finishes[finish] : undefined;
  if (finished === undefined) throw new Error(`finish ${finish} is not in the manifest's finishes`);
  const {
    baseColorFactor: [r, g, b, opacity],
    metallicFactor: metallic,
    roughnessFactor: roughness,
  } = finished.pbrMetallicRoughness;
  return { linear: [r, g, b], metallic, roughness, opacity };
};

// The model at each of a vehicle's or an assembly's sites, as the browser places it.
/** @typedef {(typeof models)[number]} Listed A model as models.json lists it, before its form and what the page adds. */
const modelsById = new Map(models.map(/** @returns {[string, Listed]} */ (model) => [model.id, model]));
/** @param {string} id */
const modelOf = (id) => {
  const model = modelsById.get(id);
  if (!model) throw new Error(`the built tree holds no ${id}`);
  return model;
};

// Each wearable worn on the doll, as the sites the browser composes its worn view from (tools/dress.mjs). A tree with no
// wearable, such as one of mobs alone, needs no doll. The player's are the pages' own; each other doll's go in `dolls/`.
const wearables = new Set(models.filter((model) => isWearable(model, models)));
const dressingFile = readDressing(root);
const dressings = dollDressings(dressingFile);
const dressing = dollDressing(dressingFile, PLAYER);
const doll = wearables.size > 0 ? readDoll(built, manifest, dressing) : undefined;
/** @param {string} id */
const boxOf = (id) => modelBox(readFileSync(join(built, modelOf(id).file)));
/**
 * @param {string} id
 * @returns {Readonly<Record<string, Vec3>>}
 */
const anchorsOf = (id) => {
  const { sidecar } = modelOf(id);
  /** @type {Sidecar} */
  const entry = sidecar ? JSON.parse(readFileSync(join(built, sidecar), 'utf8')) : {};
  return entry.anchors ?? {};
};
// A wearable shows itself worn beside its loose views, and any other model that comes apart shows its components apart.
/** @param {Listed} model */
const apart = (model) => {
  const components = modelComponents(readFileSync(join(built, model.file)));
  return components ? { ...model, components } : model;
};
const history = values.history ? readHistory(values.history) : undefined;
// Each model and vehicle against the release, through the renames since, by the code that writes the next release's history.
const stands = history && standings(history, hashModels(built, manifest), manifest.renames);
const shown = models.map((model) => {
  const entry =
    doll && wearables.has(model)
      ? { ...model, worn: wornSites(model, { dressing, doll, models, boxOf, anchorsOf }) }
      : apart(model);
  const paint = Object.fromEntries(
    Object.entries(showcasePaint)
      .filter(([area]) => (model.paintable ?? []).includes(area))
      .map(([area, finish]) => [area, paintOf(finish)]),
  );
  return {
    ...entry,
    form: formOf(entry),
    ...(Object.keys(paint).length ? { paint } : {}),
    ...(stands ? { history: lookup(stands, model.id, 'history standing') } : {}),
  };
});
/** @param {readonly PlacementSite[]} sites */
const missingParts = (sites) =>
  sites.flatMap(({ part, stowed }) => [part, ...Object.values(stowed ?? {})]).filter((id) => !modelsById.has(id));
/** @param {readonly PlacementSite[]} sites */
const placedSites = (sites) =>
  sites.map(({ id: site, part, at, mirror, finish, rides }) => ({
    site,
    model: part,
    at,
    ...(mirror ? { mirror } : {}),
    ...(rides ? { rides } : {}),
    ...(finish ? { paint: Object.fromEntries(Object.entries(finish).map(([area, id]) => [area, paintOf(id)])) } : {}),
  }));

// The kit a vehicle's load-outs stow, as sites of their own `in` the locker's: each item seated in its slot
// (tools/stowage.mjs), a far twin's slot turned rather than reflected, since an item is never mirrored.
/** @param {readonly PlacementSite[]} sites */
const stowedSites = (sites) => {
  const stowing = sites.filter(
    /** @returns {site is PlacementSite & { stowed: NonNullable<PlacementSite['stowed']> }} */
    (site) => site.stowed !== undefined,
  );
  const stowage = readStowage(
    built,
    manifest.models,
    stowing.flatMap(({ part, stowed }) => [part, ...Object.values(stowed)]),
  );
  /** @param {string} id */
  const stowableOf = (id) => {
    const stowable = stowage.get(id);
    if (!stowable) throw new Error(`the built tree holds no stowage of ${id}`);
    return stowable;
  };
  return stowing.flatMap(({ id, part, at, mirror, stowed }) =>
    Object.entries(stowed).map(([slotId, item]) => {
      const slot = stowableOf(part).slots.find((own) => own.id === slotId);
      if (!slot) throw new Error(`${id}: ${part} has no stowage slot ${slotId}`);
      const [seat] = stowableOf(item).seats;
      if (!seat) throw new Error(`${id}: ${item} has no stowage seat for ${slotId}`);
      const { rotation, at: offset } = stowedPose(mirror ? farSlot(slot.frame, MIRRORED_AXIS) : slot.frame, seat.frame);
      return {
        site: `${id}/${slotId}`,
        in: id,
        model: item,
        at: perAxis((axis) => at[axis] + offset[axis]),
        turn: mat3ToQuat(rotation),
      };
    }),
  );
};

// A vehicle weighs its sites' models together and fills the volume of their voxels. A figure comes only when every
// site's model has it, rather than a total short of what the vehicle holds.
/** @param {readonly { model: string }[]} sites */
const vehiclePhysical = (sites) => {
  const parts = sites.map(({ model }) => modelOf(model));
  /** @param {'massKg' | 'volumeM3'} key */
  const total = (key) => {
    let sum = 0;
    for (const part of parts) {
      const figure = part[key];
      if (figure === undefined) return undefined;
      sum += figure;
    }
    return sum;
  };
  const massKg = total('massKg');
  const volumeM3 = total('volumeM3');
  return {
    ...(massKg === undefined ? {} : { massKg }),
    ...(volumeM3 === undefined ? {} : { volumeM3 }),
  };
};

// Each vehicle the manifest places (tools/placements.mjs), with its tags and the model at each site, its stowed kit
// among them; a vehicle has no keywords of its own.
const vehicles = manifest.vehicles.map(({ id, title, pack, path, tags }) => {
  if (modelsById.has(id)) throw new Error(`vehicle ${id} shares its id with a model`);
  /** @type {VehiclePlacements} */
  const { sites } = JSON.parse(readFileSync(join(built, pack, path), 'utf8'));
  const missing = missingParts(sites);
  if (missing.length > 0) throw new Error(`vehicle ${id} places models the tree does not hold: ${missing.join(' ')}`);
  const placed = [...placedSites(sites), ...stowedSites(sites)];
  return {
    id,
    title,
    placements: `${pack}/${path}`,
    tags: tags ?? {},
    keywords: [],
    sites: placed,
    form: formOf({ sites: placed }),
    ...vehiclePhysical(placed),
    ...(stands
      ? {
          history: vehicleStanding(
            lookup(stands, id, 'history standing'),
            placed.map(({ model }) => lookup(stands, model, 'history standing')),
          ),
        }
      : {}),
  };
});

// Each assembly the kits build (tools/assemblies.mjs), for the review page to draw on its own. The kits are read from
// source, so a tree built before a kit gained a part leaves out the assemblies it cannot place.
const vehicleIds = new Set(vehicles.map(({ id }) => id));
const assemblies = readAssemblies(root)
  .filter(({ sites }) => missingParts(sites).length === 0)
  .map(({ id, sites }) => {
    if (modelsById.has(id) || vehicleIds.has(id))
      throw new Error(`assembly ${id} shares its id with a model or vehicle`);
    const fused = modelsById.get(id.slice(0, -ASSEMBLY_SUFFIX.length));
    const placed = placedSites(sites);
    return {
      id,
      title: `${fused?.title ?? id.slice(0, -ASSEMBLY_SUFFIX.length).replaceAll('_', ' ')} assembly`,
      tags: fused?.tags ?? {},
      keywords: [],
      sites: placed,
      form: formOf({ sites: placed }),
      ...vehiclePhysical(placed),
    };
  });

// Node flags stripTypeScriptTypes as experimental on every call; that one warning is dropped, any other still shows.
/** @param {string} source */
function strippedTypes(source) {
  // Typed as a method so that it takes the warning and the rest as they come: its overloads do not forward a rest.
  /** @type {{ emitWarning(warning: string | Error, ...rest: unknown[]): void }} */
  const original = { emitWarning: process.emitWarning };
  process.emitWarning = (warning, ...rest) => {
    if (!String(warning).includes('stripTypeScriptTypes')) original.emitWarning.call(process, warning, ...rest);
  };
  try {
    return stripTypeScriptTypes(source);
  } finally {
    process.emitWarning = original.emitWarning;
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of SITE_FILES) cpSync(join(here, f), join(out, f));
for (const f of TOOLS_FILES) cpSync(join(root, 'tools', f), join(out, f));
// The motion package is TypeScript, which a browser cannot load, so it ships as a copy with its types stripped, and
// each page's import map points the source path the modules import it by (which node and tsc resolve) at that copy.
// The modules of TOOLS_FILES ship the same way, by the path under tools/ the site's modules import them by.
const MOTION_SOURCE = '../tools/packages/motion/src/motion.ts';
const SOURCE_COPIES = {
  [MOTION_SOURCE]: './motion.mjs',
  ...Object.fromEntries(TOOLS_FILES.map((file) => [`../tools/${file}`, `./${file}`])),
};
writeFileSync(join(out, 'motion.mjs'), strippedTypes(readFileSync(join(root, MOTION_SOURCE.slice(3)), 'utf8')));
// The doll's rig and the shared poses, for the pose page (site/pose.mjs) and the pose sheets (tools/pose-sheet.mjs).
if (doll) {
  const poses = readdirSync(join(root, POSES))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .sort();
  // `doll` is the bare doll's sites, so the page can pose it undressed; a wearable's worn sites extend them. `clips`
  // names the clip actor's plain clips and its walk speed, which paces its walk; `motions`, the clips baked for the doll.
  const rig = dollRig(doll, dressing);
  const actor = modelsById.get(rig.clips);
  if (!actor?.clips) throw new Error(`rig ${rig.id}: the tree holds no clips of ${rig.clips}`);
  // The press check and each strike play on the page as clips through their key frames' pose files, each at its own
  // time; a generator writes those files, so one missing means it has not been run since its key frames changed.
  /** @type {{ sequences: Readonly<Record<string, Sequence>>; tool: string }[]} */
  const generated = [
    { sequences: { 'press check': pressCheckClip(readPressCheck(root)) }, tool: 'tools/press-check.mjs' },
    { sequences: wieldSequences(readWields(root)), tool: 'tools/wields.mjs' },
  ];
  for (const { sequences, tool } of generated) {
    const unwritten = [
      ...new Set(Object.values(sequences).flatMap(({ keys }) => keys.map(({ fixture }) => fixture))),
    ].filter((name) => !poses.includes(name));
    if (unwritten.length > 0)
      throw new Error(`sequence frames with no pose file (node ${tool}): ${unwritten.join(', ')}`);
  }
  const sequences = Object.fromEntries(generated.flatMap((own) => Object.entries(own.sequences)));
  const motions = manifest.motions.map(({ id, pack, path }) => ({ id, file: outputPath(pack, path) }));
  writeFileSync(
    join(out, 'rig.json'),
    JSON.stringify({
      ...rig,
      clips: { file: actor.clips, walkSpeed: actor.walkSpeed },
      motions,
      doll: doll.sites,
      poses,
      sequences,
    }),
  );
  mkdirSync(join(out, 'poses'));
  for (const name of poses) cpSync(join(root, POSES, `${name}.json`), join(out, 'poses', `${name}.json`));
  // Each other doll's rig, its bare sites and the sites of each wearable it can wear, for the pose page to show it at
  // rest or in a pose file written for its rig; the poses, clips and sequences above are the player's, named by its
  // bones. A wearable the doll has no place for is not drawn on it, and `skipped` says why, so the page names it rather
  // than leave it out unseen.
  mkdirSync(join(out, 'dolls'));
  for (const other of dressings.filter(({ id }) => id !== PLAYER)) {
    const otherDoll = readDoll(built, manifest, other);
    /** @type {Record<string, ReturnType<typeof wornSites>>} */
    const worn = {};
    /** @type {Record<string, string>} */
    const skipped = {};
    for (const model of wearables) {
      const refusal = wornRefusal(model, { dressing: other, doll: otherDoll, models });
      if (refusal) skipped[model.id] = refusal;
      else worn[model.id] = wornSites(model, { dressing: other, doll: otherDoll, models, boxOf, anchorsOf });
    }
    writeFileSync(
      join(out, 'dolls', `${other.id}.json`),
      JSON.stringify({ ...dollRig(otherDoll, other), doll: otherDoll.sites, worn, skipped }),
    );
  }
}
if (!values['no-tree'])
  cpSync(built, join(out, 'built'), { recursive: true, filter: (src) => !src.endsWith('.import') });
for (const model of models)
  if (model.clips && model.body) {
    /** @type {BuiltClips} */
    const clips = JSON.parse(readFileSync(join(built, model.clips), 'utf8'));
    /** @type {SeededBody} */
    const body = JSON.parse(readFileSync(join(built, model.body), 'utf8'));
    mkdirSync(dirname(join(out, 'built', model.clips)), { recursive: true });
    writeFileSync(join(out, 'built', model.clips), JSON.stringify(plainClips(clips, body, model.clips)));
  }
const sounds = manifest.sounds.map(({ id, object, surface, pack, variants }) => ({
  id,
  object,
  surface,
  takes: variants.map(({ seed, path }) => ({ seed, url: `built/${outputPath(pack, path)}` })),
}));
writeFileSync(join(out, 'sounds.json'), JSON.stringify({ sounds }));
/** @type {unknown} */
const vocabulary = JSON.parse(readFileSync(join(root, VOCABULARY), 'utf8'));
if (!isObject(vocabulary)) throw new Error(`${VOCABULARY}: must hold an object`);
const { categories, facets, dimensions } = vocabulary;
writeFileSync(
  join(out, 'models.json'),
  JSON.stringify({
    taxonomy: { categories, facets, dimensions },
    models: shown,
    vehicles,
    assemblies,
    ...(history ? { release: { version: history.version, url: `${REPOSITORY}/releases/tag/` } } : {}),
  }),
);
// A viewer is served only once its package is built (site/build-viewers.mjs), and linked only when served, so a site
// built without the viewers links nothing it lacks.
const listed = readTools(root);
const tools = listed.filter(({ viewer }) => !viewer || existsSync(viewerDist(root, viewer)));
const unbuilt = listed.filter((tool) => !tools.includes(tool)).map(({ viewer }) => viewer);
if (values['require-viewers'] && unbuilt.length > 0)
  throw new Error(`unbuilt viewers (node site/build-viewers.mjs): ${unbuilt.join(' ')}`);
for (const tool of tools) {
  if (tool.page !== undefined) cpSync(join(here, tool.page), join(out, tool.page), { recursive: true });
  else cpSync(viewerDist(root, tool.viewer), join(out, tool.viewer), { recursive: true });
}
const index = readFileSync(join(out, 'index.html'), 'utf8');
if (!index.includes(NAV_MARK)) throw new Error(`site/index.html has no ${NAV_MARK} for the tool links`);
writeFileSync(join(out, 'index.html'), index.replace(NAV_MARK, toolLinks(tools)));
for (const page of readdirSync(out).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(out, page), 'utf8');
  writeFileSync(
    join(out, page),
    html.replace(
      '"imports": {',
      `"imports": {\n${Object.entries(SOURCE_COPIES)
        .map(([source, copy]) => `        "${source}": "${copy}",`)
        .join('\n')}`,
    ),
  );
}
const unlinked = unlinkedTools(out, tools);
if (unlinked.length > 0)
  throw new Error(`the site serves tool pages that site/tools.json does not list: ${unlinked.join(' ')}`);
if (values.analytics) addAnalytics(out, versionHtml(readVersion(root)));
writeFileSync(join(out, '.nojekyll'), '');
console.log(
  `${models.length} models, ${vehicles.length} vehicles, ${assemblies.length} assemblies and ${sounds.length} sounds into ${out}`,
);
