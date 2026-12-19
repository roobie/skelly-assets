/** @import { Quat } from '../packages/mobgen/src/core/math.ts' */
/** @import { AxisIndex, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @import { Building, BuildingKit } from '../packages/thing-core/src/building.ts' */
/** @import { ManifestModelInput } from '../manifest.mjs' */
/** @import { ComposedModel, RecipeEntry, Site } from './architecture-helpers.mjs' */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { Quaternion, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isList } from '../../site/isList.mjs';
import { add } from '../../site/kinematics.mjs';
import { lookup, valueFor } from '../../site/lookup.mjs';
import { exportBuildingKits, readBuildingKits } from '../buildingKits.mjs';
import { exportPool, exportRecipes } from '../exports.mjs';
import { isObject } from '../facetTerms.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { buildManifest, MANIFEST_SCHEMA, manifestJson, treeDifferences } from '../manifest.mjs';
import { itemBuilding, loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { loadThingRecipe } from '../packages/thing-authoring-tool/src/exports.ts';
import { readBuilding, readBuildingKit } from '../packages/thing-core/src/building.ts';
import { manifestJsonSchema } from '../packages/thing-core/src/manifestJsonSchema.ts';
import { exportCache } from '../packages/thing-export/src/cache.ts';
import { installJsonnetSources } from '../sources.mjs';
import { close, glbBounds } from './architecture-helpers.mjs';
import { itemAt } from './itemAt.mjs';

/** @typedef {Building['layout']} Layout */
/** @typedef {Layout['kind']} LayoutKind */
/** @typedef {NonNullable<Building['datums']>[string]} Frame A building's datum frame, in its module's own frame. */
/** @typedef {{ sites: ComposedModel[] }} Example An accepted arrangement of building modules. */
/** @typedef {ComposedModel & { building: Building }} Placed A model of an example, with the building module it names. */
/**
 * @template {LayoutKind} K
 * @typedef {Placed & { building: Building & { layout: Extract<Layout, { kind: K }> } }} PlacedAs
 */

await installJsonnetSources();
const catalogue = (await import('../packages/thing-authoring-tool/src/cli/content.ts')).readCatalogue();
const pack = 'skelly.structures';
const definitions = readBuildingKits();
const items = catalogue.items.filter(
  ({ building }) => building !== undefined && ['medieval_timber', 'medieval_stone'].includes(building.kit.id),
);
const itemById = new Map(items.map((item) => [item.id, item]));
/** @type {{ production: RecipeEntry[]; cottage: Example; dungeon: Example; wallwalk: Example }} */
const { production, cottage, dungeon, wallwalk } = JSON.parse(
  evaluateJsonnet(`{
  production: import 'models/recipes/${pack}.jsonnet',
  cottage: import 'models/architecture/timber-cottage.example.jsonnet',
  dungeon: import 'models/architecture/stone-dungeon.example.jsonnet',
  wallwalk: import 'models/architecture/stone-wallwalk.example.jsonnet',
}`),
);
const recipe = production.filter(({ source }) => itemById.has(source));
const examples = [cottage, dungeon, wallwalk];
/**
 * @param {string} file
 * @returns {unknown}
 */
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
/**
 * The object a JSON file holds.
 * @param {string} file
 */
const objectAt = (file) => {
  const value = json(file);
  assert.ok(isObject(value), `${file} holds an object`);
  return value;
};
/** @param {string} directory */
const filesUnder = (directory) =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .sort();
const credit = () => ({ author: 'Fixture Author', licence: 'fixture' });
/**
 * @param {Vector3} v
 * @returns {Vec3}
 */
const vecOf = ({ x, y, z }) => [x, y, z];
/**
 * @param {Quaternion} q
 * @returns {Quat}
 */
const quatOf = ({ x, y, z, w }) => [x, y, z, w];
/**
 * @param {number} degrees
 * @returns {Quat}
 */
const yaw = (degrees) => quatOf(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180));
/**
 * @param {Site} site
 * @param {Vec3} point
 * @returns {Vec3}
 */
const transform = (site, point) =>
  vecOf(new Vector3(...point).applyQuaternion(new Quaternion(...site.turn)).add(new Vector3(...site.at)));
/**
 * @param {Site} parent
 * @param {Site} child
 * @returns {Site}
 */
const compose = (parent, child) => ({
  at: transform(parent, child.at),
  turn: quatOf(new Quaternion(...parent.turn).multiply(new Quaternion(...child.turn))),
});
/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const distance = (a, b) => Math.hypot(...a.map((v, axis) => v - itemAt(b, axis)));
/** @param {{ kit: Building['kit']; layout: Extract<Layout, { join: string }> }} building */
const profile = (building) => `${building.kit.id}@${building.kit.revision}/${building.layout.join}`;
/**
 * @param {Site} site
 * @param {Vec3} vector
 */
const direction = (site, vector) => new Vector3(...vector).applyQuaternion(new Quaternion(...site.turn));
/**
 * @param {Site} site
 * @param {Vec3} point
 * @returns {Vec3}
 */
const untransform = (site, point) =>
  vecOf(new Vector3(...point).sub(new Vector3(...site.at)).applyQuaternion(new Quaternion(...site.turn).invert()));
/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {string} message
 */
const coincident = (a, b, message) => assert.ok(distance(a, b) < 1e-6, `${message}: ${a} != ${b}`);
/**
 * @param {Site} site
 * @param {Frame} frame
 */
const worldFrame = (site, frame) => ({
  at: transform(site, frame.at),
  normal: direction(site, frame.normal),
  up: direction(site, frame.up),
});
/**
 * @param {ReturnType<typeof worldFrame>} a
 * @param {ReturnType<typeof worldFrame>} b
 * @param {boolean} opposite
 */
const alignedFrames = (a, b, opposite) =>
  distance(a.at, b.at) < 1e-6 &&
  Math.abs(a.normal.dot(b.normal) - (opposite ? -1 : 1)) < 1e-6 &&
  Math.abs(a.up.dot(b.up) - 1) < 1e-6;
/**
 * @param {number} v
 * @param {number} lo
 * @param {number} hi
 */
const inRange = (v, lo, hi) => v >= lo - 1e-6 && v <= hi + 1e-6;
/**
 * The join of a kit a module names, which the kit must hold.
 * @param {ReadonlyMap<string, BuildingKit>} kits
 * @param {{ kit: Building['kit']; layout: Extract<Layout, { join: string }> }} building
 */
const joinOf = (kits, { kit, layout }) =>
  lookup(valueFor(kits, kit.id, 'building kit').joins ?? {}, layout.join, 'building join');

/**
 * The sites whose module has the layout `kind`.
 * @template {LayoutKind} K
 * @param {K} kind
 * @returns {(site: Placed) => site is PlacedAs<K>}
 */
const placedAs = (kind) => {
  /**
   * @param {Placed} site
   * @returns {site is PlacedAs<K>}
   */
  const is = (site) => site.building.layout.kind === kind;
  return is;
};

// Check the accepted source arrangements using only module semantics and their instance transforms.
/**
 * @param {Example} example
 * @param {ReadonlyMap<string, Building>} entries
 * @param {ReadonlyMap<string, BuildingKit>} kits
 * @param {Site} parent
 */
const checkComposition = (example, entries, kits, parent) => {
  /** @type {Placed[]} */
  const sites = example.sites.map((site) => ({
    ...site,
    ...compose(parent, site),
    building: valueFor(entries, site.model, 'building module'),
  }));
  /**
   * @template {LayoutKind} K
   * @param {K} kind
   */
  const withKind = (kind) => sites.filter(placedAs(kind));
  const walls = withKind('wall-infill'),
    nodes = withKind('shared-node');
  for (const wall of walls)
    for (const at of wall.building.layout.nodes) {
      const required = transform(wall, at);
      assert.equal(
        nodes.filter(
          (node) =>
            profile(node.building) === profile(wall.building) &&
            distance(transform(node, node.building.layout.at), required) < 1e-6,
        ).length,
        1,
        `${wall.site}: shared node`,
      );
    }
  for (const [i, node] of nodes.entries())
    for (const other of nodes.slice(i + 1)) {
      assert.ok(
        distance(transform(node, node.building.layout.at), transform(other, other.building.layout.at)) > 1e-6,
        'no duplicate/conflicting shared nodes',
      );
    }
  /**
   * @param {PlacedAs<'shared-node'> | PlacedAs<'wall-infill'>} host
   * @param {Vec3} point
   */
  const capContains = (host, point) => {
    const p = untransform(host, point),
      { layout } = host.building;
    const join = joinOf(kits, host.building);
    if (layout.kind === 'shared-node') {
      return (
        Math.abs(p[1] - layout.at[1] - join.height) < 1e-6 &&
        Math.abs(p[0] - layout.at[0]) <= join.nodeWidth / 2 + 1e-6 &&
        Math.abs(p[2] - layout.at[2]) <= join.nodeWidth / 2 + 1e-6
      );
    }
    return (
      Math.abs(p[1] - join.height) < 1e-6 &&
      inRange(p[0], layout.nodes[0][0] + join.nodeWidth / 2, layout.nodes[1][0] - join.nodeWidth / 2) &&
      Math.abs(p[2]) <= join.depth / 2 + 1e-6
    );
  };
  for (const span of withKind('span')) {
    for (const x of span.building.layout.supportX) {
      const support = transform(span, [x, 0, 0]);
      assert.ok(
        [...walls, ...nodes].some((host) => capContains(host, support)),
        `${span.site}: support datum`,
      );
    }
  }
  let repeatJoins = 0;
  for (const site of [...withKind('span'), ...withKind('edge-run')]) {
    const { layout } = site.building;
    if (layout.repeat === undefined) continue;
    const next = transform(site, layout.repeat);
    const candidates = sites.filter((other) => other.model === site.model && distance(other.at, next) < 1e-6);
    assert.ok(candidates.length <= 1, 'repeat has at most one next placement');
    for (const neighbour of candidates) {
      /** @type {[Vec3, Vec3]} */
      const ends =
        layout.kind === 'span'
          ? [
              [0, 0, layout.extentZ[1]],
              [0, 0, layout.extentZ[0]],
            ]
          : [
              [layout.extentX[1], 0, 0],
              [layout.extentX[0], 0, 0],
            ];
      coincident(transform(site, ends[0]), transform(neighbour, ends[1]), 'repeat planes abut');
      repeatJoins += 1;
    }
  }
  assert.equal(repeatJoins, 2, 'each accepted fixture demonstrates two axial repeat joins');
  for (const verge of sites) {
    const seat = verge.building.datums?.attachment;
    if (seat === undefined) continue;
    const attachment = worldFrame(verge, seat);
    const ends = sites.flatMap((site) =>
      ['front', 'rear'].flatMap((id) => {
        const frame = site.building.datums?.[id];
        return frame === undefined ? [] : [worldFrame(site, frame)];
      }),
    );
    assert.equal(ends.filter((end) => alignedFrames(attachment, end, true)).length, 1, 'verge seats on one roof end');
  }
  for (const insert of withKind('static-insert')) {
    const { opening, frame } = insert.building.layout;
    const targets = sites
      .filter((site) => site.model === opening.model)
      .flatMap((site) =>
        (site.building.apertures ?? [])
          .filter(({ id }) => id === opening.aperture)
          .map((aperture) => worldFrame(site, aperture.frame)),
      );
    assert.equal(
      targets.filter((target) => alignedFrames(worldFrame(insert, frame), target, false)).length,
      1,
      'static insert aligns with its explicitly named aperture',
    );
  }
  for (const attachment of withKind('face-attachment')) {
    const frame = worldFrame(attachment, attachment.building.layout.frame);
    assert.ok(
      walls.some((wall) => {
        const p = untransform(wall, frame.at),
          join = joinOf(kits, wall.building);
        return (
          Math.abs(p[2] - join.depth / 2) < 1e-6 &&
          inRange(p[1], 0, join.height) &&
          inRange(p[0], wall.building.layout.nodes[0][0], wall.building.layout.nodes[1][0]) &&
          frame.normal.dot(direction(wall, [0, 0, 1])) < -1 + 1e-6
        );
      }),
      `${attachment.site}: meets exterior face, not wall centre`,
    );
  }
  const named = new Map(sites.map((site) => [site.site, site]));
  /**
   * The module of the site `name`, which must have the layout `kind`.
   * @template {LayoutKind} K
   * @param {string} name
   * @param {K} kind
   */
  const namedAs = (name, kind) => {
    const site = valueFor(named, name, 'site');
    assert.ok(placedAs(kind)(site), `${name} is no ${kind}`);
    return site.building;
  };
  /**
   * @param {string} name
   * @param {Vec3} at
   */
  const pointOn = (name, at) => transform(valueFor(named, name, 'site'), at);
  /**
   * @param {Building} building
   * @param {string} datum
   */
  const datumOf = ({ datums }, datum) => lookup(datums ?? {}, datum, 'datum');
  if (withKind('stair-flight').length) {
    const lower = namedAs('lower-flight', 'stair-flight'),
      upper = namedAs('upper-flight', 'stair-flight');
    const landing = namedAs('middle-landing', 'surface').layout;
    const deck = namedAs('walk-floor-4', 'surface').layout;
    const approach = namedAs('approach', 'surface').layout;
    coincident(
      pointOn('approach', [0, approach.top, approach.footprint.z[1]]),
      pointOn('lower-flight', datumOf(lower, 'lower_approach').at),
      'approach to first riser',
    );
    coincident(
      pointOn('lower-flight', datumOf(lower, 'upper_edge').at),
      pointOn('middle-landing', [0, landing.top, landing.footprint.z[0]]),
      'first landing',
    );
    coincident(
      pointOn('middle-landing', [0, landing.top, landing.footprint.z[1]]),
      pointOn('upper-flight', datumOf(upper, 'lower_approach').at),
      'second approach',
    );
    coincident(
      pointOn('upper-flight-support', [0, landing.top, 0]),
      pointOn('upper-flight', [0, 0, 0]),
      'solid flight support',
    );
    coincident(
      pointOn('upper-flight', datumOf(upper, 'upper_edge').at),
      pointOn('walk-floor-4', [0, deck.top, deck.footprint.z[0]]),
      'finished deck',
    );
    const wall = namedAs('wall-1-4', 'wall-infill');
    const join = joinOf(kits, wall);
    coincident(
      pointOn('wall-1-4', [0, join.height, 0]),
      pointOn('walk-floor-4', [deck.footprint.x[1], deck.bottom, 0]),
      'deck underside',
    );
    const edge = namedAs('end-parapet', 'edge-run').layout,
      side = namedAs('parapet-1-6', 'edge-run').layout;
    coincident(
      pointOn('end-parapet', [edge.extentX[1], 0, -edge.depth / 2]),
      pointOn('parapet-1-6', [side.extentX[0], 0, 0]),
      'parapet return abuts',
    );
  }
};

// A small reference consumer, not a universal solver. Every semantic decision comes from shipped metadata.
/**
 * @param {Building} wall
 * @param {Building} node
 * @param {Site} parent
 */
const corner = (wall, node, parent) => {
  const wallLayout = wall.layout,
    nodeLayout = node.layout;
  assert.ok(wallLayout.kind === 'wall-infill', `expected a wall, not a ${wallLayout.kind}`);
  assert.ok(nodeLayout.kind === 'shared-node', `expected a node, not a ${nodeLayout.kind}`);
  assert.equal(
    profile({ kit: wall.kit, layout: wallLayout }),
    profile({ kit: node.kit, layout: nodeLayout }),
    'incompatible node profile',
  );
  const walls = [yaw(0), yaw(90)].map((turn) =>
    compose(parent, {
      at: vecOf(new Vector3(...wallLayout.nodes[0]).applyQuaternion(new Quaternion(...turn)).negate()),
      turn,
    }),
  );
  const requirements = walls.flatMap((site) => wallLayout.nodes.map((at) => transform(site, at)));
  const unique = requirements.filter((at, i) => requirements.findIndex((other) => distance(at, other) < 1e-6) === i);
  /** @type {Site[]} */
  const nodes = unique.map((at) => ({
    at: vecOf(new Vector3(...at).sub(new Vector3(...nodeLayout.at).applyQuaternion(new Quaternion(...parent.turn)))),
    turn: parent.turn,
  }));
  /** @param {readonly Site[]} providers */
  const check = (providers) => {
    for (const at of requirements) {
      assert.equal(
        providers.filter((site) => distance(transform(site, nodeLayout.at), at) < 1e-6).length,
        1,
        'one provider per shared node',
      );
    }
  };
  check(nodes);
  assert.equal(requirements.length, 4);
  assert.equal(nodes.length, 3, 'the corner shares one post/pier');
  assert.throws(() => check([...nodes, itemAt(nodes, 0)]), /one provider/);
  return { walls, nodes };
};

/**
 * The building kit a document is, which the readers must accept.
 * @param {unknown} value
 */
const kitFrom = (value) => {
  const kit = readBuildingKit(value);
  assert.ok(kit !== undefined, 'a building kit document the readers accept');
  return kit;
};

test('production building sidecars, kit discovery, geometry and cached rebuilds preserve the same contract', async () => {
  const root = mkdtempSync(join(tmpdir(), 'building-metadata-'));
  try {
    mkdirSync(join(root, 'models/recipes'), { recursive: true });
    for (const extension of ['jsonnet', 'json']) {
      writeFileSync(join(root, `models/recipes/${pack}.${extension}`), JSON.stringify(recipe));
      writeFileSync(
        join(root, `models/building-kits.${extension}`),
        JSON.stringify(definitions.map(({ pack, kit }) => ({ pack, kit }))),
      );
    }
    /** @param {string} directory */
    const run = async (directory) => {
      const out = join(root, directory);
      const pool = exportPool(join(root, 'cache'));
      const exported = await exportRecipes({ root, out, tools: ['thing'], pool }).finally(() => pool.close());
      const kits = exportBuildingKits({ root, out, models: exported.models });
      const manifest = buildManifest({
        models: exported.models.map((model) => ({ ...model, title: valueFor(itemById, model.id, 'item').title })),
        buildingKits: kits.buildingKits,
        files: [...exported.files, ...kits.files],
        credit,
      });
      writeFileSync(join(out, 'manifest.json'), manifestJson(manifest));
      writeFileSync(join(out, MANIFEST_SCHEMA), manifestJson(manifestJsonSchema()));
      assert.deepEqual(
        treeDifferences({
          files: filesUnder(out).map((file) => `built/${file}`),
          manifest,
          declared: new Set([pack, `${pack}.smooth`]),
        }),
        [],
      );
      return { out, manifest, usage: pool.usage() };
    };
    assert.equal(items.length, 22, 'all accepted timber and stone modules have metadata');
    assert.equal(recipe.length, items.length, 'each is in its production recipe');
    const cold = await run('cold');
    const warm = await run('warm');
    assert.deepEqual(cold.usage, { generated: items.length, reused: 0 });
    assert.deepEqual(warm.usage, { generated: 0, reused: items.length });
    assert.deepEqual(filesUnder(cold.out), filesUnder(warm.out));
    for (const path of filesUnder(cold.out)) {
      assert.deepEqual(readFileSync(join(cold.out, path)), readFileSync(join(warm.out, path)), path);
    }
    /** @type {Map<string, Building>} */
    const entries = new Map();
    const { buildingKits } = cold.manifest;
    assert.ok(buildingKits !== undefined, 'the manifest lists the building kits');
    const kits = new Map(
      buildingKits.map((entry) => [entry.id, kitFrom(json(join(cold.out, entry.pack, entry.path)))]),
    );
    const index = json(join(cold.out, pack, 'things/index.json'));
    assert.ok(isList(index), 'the pack indexes its things');
    for (const model of cold.manifest.models) {
      assert.ok(model.building, model.id);
      assert.ok(model.smooth, model.id);
      const entry = objectAt(join(cold.out, model.pack, model.building.path));
      const building = readBuilding(entry.building);
      assert.ok(building !== undefined, `${model.id}: a building module the readers accept`);
      assert.deepEqual(building, valueFor(itemById, model.id, 'item').building, model.id);
      assert.deepEqual(building.kit, model.building.kit);
      assert.deepEqual(
        index.find((each) => isObject(each) && each.id === model.id),
        entry,
      );
      entries.set(model.id, building);
      const kit = valueFor(kits, building.kit.id, 'building kit');
      const layout = building.layout;
      for (const { pack: filePack, path } of [model, model.smooth]) {
        const bytes = readFileSync(join(cold.out, filePack, path));
        const [min, max] = glbBounds(bytes);
        if (layout.kind === 'wall-infill' || layout.kind === 'shared-node') {
          const join = lookup(kit.joins ?? {}, layout.join, 'building join');
          /** @type {[number, number]} */
          const x =
            layout.kind === 'shared-node'
              ? [layout.at[0] - join.nodeWidth / 2, layout.at[0] + join.nodeWidth / 2]
              : [layout.nodes[0][0] + join.nodeWidth / 2, layout.nodes[1][0] - join.nodeWidth / 2];
          close(min[0], x[0], `${model.id} exported left join plane`);
          close(max[0], x[1], `${model.id} exported right join plane`);
          close(min[1], 0, `${model.id} exported base`);
          close(max[1], join.height, `${model.id} exported cap`);
          close(min[2], -join.depth / 2, `${model.id} exported rear`);
          close(max[2], join.depth / 2, `${model.id} exported exterior`);
        }
        if (layout.kind === 'span') {
          close(min[2], layout.extentZ[0], `${model.id} axial start`);
          close(max[2], layout.extentZ[1], `${model.id} axial end`);
          /** @type {Building['section']} */
          const section = building.section;
          assert.ok(section !== undefined, `${model.id}: a span has a section`);
          const reach =
            section.kind === 'pitched-shell'
              ? section.halfSpan + section.overhang
              : section.kind === 'triangular-panel'
                ? section.halfSpan
                : section.kind === 'semicircular-shell'
                  ? section.outerRadius
                  : section.radius;
          close(min[0], -reach, `${model.id} horizontal extent`);
          close(max[0], reach, `${model.id} horizontal extent`);
          if (section.kind !== 'pitched-shell') close(min[1], 0, `${model.id} spring/support datum`);
          if (section.kind === 'pitched-shell') assert.ok(min[0] < layout.supportX[0], 'eaves are not support lines');
        }
        if (layout.kind === 'edge-run') {
          close(min[0], layout.extentX[0], 'parapet repeat start');
          close(max[0], layout.extentX[1], 'parapet repeat end');
          close(min[1], 0, 'parapet base');
          close(max[1], layout.height, 'merlon cap');
          close(max[2] - min[2], layout.depth, 'parapet depth');
        }
        if (layout.kind === 'face-attachment') close(min[2], layout.frame.at[2], 'buttress attachment, not centre');
        if (layout.kind === 'stair-flight' || building.apertures) {
          const scene = (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
          scene.updateMatrixWorld(true);
          if (layout.kind === 'stair-flight') {
            close(max[1], layout.rise, 'stair head');
            close(max[0] - min[0], layout.width, 'stair width');
            close(min[2], -layout.run / 2, 'stair approach');
            close(max[2], layout.run / 2, 'stair upper edge');
            let top = 0;
            for (const [i, rise] of layout.risers.entries()) {
              top += rise;
              const ray = new Raycaster(
                new Vector3(0, layout.rise + 1, -layout.run / 2 + (i + 0.5) * layout.treadDepth),
                new Vector3(0, -1, 0),
              );
              const hit = ray.intersectObject(scene, true)[0];
              assert.ok(hit, `tread ${i}`);
              close(hit.point.y, top, `exported tread ${i}`);
            }
          }
          for (const aperture of building.apertures ?? []) {
            const p = aperture.profile;
            /** @type {[number, number][]} */
            const empty =
              p.kind === 'rectangle'
                ? [0.2, 0.5, 0.8].flatMap((u) =>
                    [0.2, 0.5, 0.8].map(
                      /** @returns {[number, number]} */ (v) => [
                        p.x[0] + u * (p.x[1] - p.x[0]),
                        p.y[0] + v * (p.y[1] - p.y[0]),
                      ],
                    ),
                  )
                : [
                    [0, (p.bottom + p.spring) / 2],
                    ...[0.3, 1, Math.PI / 2, 2.5, 2.8].map(
                      /** @returns {[number, number]} */ (a) => [
                        0.8 * p.radius * Math.cos(a),
                        p.spring + 0.8 * p.radius * Math.sin(a),
                      ],
                    ),
                  ];
            const normal = new Vector3(...aperture.frame.normal),
              up = new Vector3(...aperture.frame.up);
            const across = up.clone().cross(normal);
            for (const [x, y] of empty) {
              const origin = new Vector3(...aperture.frame.at)
                .addScaledVector(across, x)
                .addScaledVector(up, y)
                .addScaledVector(normal, aperture.through[1] + 0.1);
              const ray = new Raycaster(
                origin,
                normal.clone().negate(),
                0,
                aperture.through[1] - aperture.through[0] + 0.2,
              );
              assert.equal(ray.intersectObject(scene, true).length, 0, `${model.id}: inset nominal aperture sample`);
            }
          }
        }
        if (layout.kind === 'surface') {
          /** @type {[AxisIndex, readonly [number, number]][]} */
          const spans = [
            [0, layout.footprint.x],
            [1, [layout.bottom, layout.top]],
            [2, layout.footprint.z],
          ];
          for (const [axis, span] of spans) {
            close(min[axis], span[0], `${model.id} exported low plane`);
            close(max[axis], span[1], `${model.id} exported high plane`);
          }
        }
      }
    }
    /** @param {string} id */
    const moduleNamed = (id) => valueFor(entries, id, 'building module');
    for (const degrees of [0, 90, 180, 270]) {
      /** @type {Site} */
      const parent = { at: [4, 3, -6], turn: yaw(degrees) };
      /** @type {[string, string][]} */
      const cornerPairs = [
        ['medieval_timber_wall', 'medieval_timber_post'],
        ['medieval_stone_wall', 'medieval_stone_pier'],
      ];
      for (const [wall, node] of cornerPairs) {
        corner(moduleNamed(wall), moduleNamed(node), parent);
      }
      assert.throws(
        () => corner(moduleNamed('medieval_stone_wall'), moduleNamed('medieval_timber_post'), parent),
        /incompatible node/,
      );
    }
    for (const example of examples)
      for (const turn of [
        yaw(0),
        yaw(90),
        yaw(180),
        yaw(270),
        quatOf(new Quaternion().setFromAxisAngle(new Vector3(1, 1, 0).normalize(), 0.3)),
      ]) {
        checkComposition(example, entries, kits, { at: [-7, 2, 5], turn });
      }
    assert.ok(
      dungeon.sites.some(({ site }) => site === 'vault-0'),
      'the dungeon has a vault-0',
    );
    const badSpring = {
      ...dungeon,
      sites: dungeon.sites.map((site) => (site.site === 'vault-0' ? { ...site, at: add(site.at, [0, 0.2, 0]) } : site)),
    };
    assert.throws(() => checkComposition(badSpring, entries, kits, { at: [0, 0, 0], turn: yaw(0) }), /support datum/);
    const rectangular = itemAt(moduleNamed('medieval_timber_doorway').apertures ?? [], 0).profile;
    const arched = itemAt(moduleNamed('medieval_stone_arch_doorway').apertures ?? [], 0).profile;
    assert.ok(rectangular.kind === 'rectangle', 'the timber doorway is rectangular');
    assert.ok(arched.kind === 'semicircular-head', 'the stone doorway is arched');
    close(rectangular.x[1] - rectangular.x[0], 2 * arched.radius, 'same nominal width');
    close(rectangular.y[1], arched.spring + arched.radius, 'same nominal head/crown');
    const cornerX = rectangular.x[1] - 0.04,
      cornerY = rectangular.y[1] - 0.04;
    assert.ok(
      cornerX ** 2 + (cornerY - arched.spring) ** 2 > arched.radius ** 2,
      'the rectangular leaf corner does not fit the nominal arch',
    );
    const insertModel = cold.manifest.models.find(({ id }) => moduleNamed(id).layout.kind === 'static-insert');
    assert.ok(insertModel !== undefined, 'a model is a static insert');
    assert.ok(insertModel.building !== undefined, `${insertModel.id}: a static insert has building metadata`);
    const insertPath = join(cold.out, insertModel.pack, insertModel.building.path),
      insertEntry = objectAt(insertPath);
    const insertBuilding = moduleNamed(insertModel.id);
    const insertLayout = insertBuilding.layout;
    assert.ok(insertLayout.kind === 'static-insert', `${insertModel.id} is a static insert`);
    /** @param {string} model */
    const retargeted = (model) => ({
      ...insertEntry,
      building: { ...insertBuilding, layout: { ...insertLayout, opening: { ...insertLayout.opening, model } } },
    });
    writeFileSync(insertPath, JSON.stringify(retargeted('medieval_stone_arch_doorway')));
    assert.throws(
      () => exportBuildingKits({ root, out: cold.out, models: cold.manifest.models }),
      /incompatible insert/,
    );
    writeFileSync(insertPath, JSON.stringify(retargeted('missing')));
    assert.throws(
      () => exportBuildingKits({ root, out: cold.out, models: cold.manifest.models }),
      /missing insert target/,
    );
    assert.doesNotThrow(() => exportBuildingKits({ root, out: cold.out, models: [insertModel], complete: false }));
    writeFileSync(insertPath, JSON.stringify(insertEntry));
    // A cached model cannot silently lose a kit document or carry a missing/foreign join.
    const model = itemAt(cold.manifest.models, 0);
    const { building: modelBuilding } = model;
    assert.ok(modelBuilding !== undefined, `${model.id} has building metadata`);
    assert.throws(
      () =>
        exportBuildingKits({
          root,
          out: cold.out,
          models: [{ ...model, building: { ...modelBuilding, kit: { id: 'missing', revision: 1 } } }],
        }),
      /unknown building kit/,
    );
    const file = join(cold.out, model.pack, modelBuilding.path);
    const entry = objectAt(file);
    writeFileSync(file, JSON.stringify({ ...entry, id: 'wrong_model' }));
    assert.throws(() => exportBuildingKits({ root, out: cold.out, models: [model] }), /different model/);
    writeFileSync(file, JSON.stringify({ ...entry, building: undefined }));
    assert.throws(() => exportBuildingKits({ root, out: cold.out, models: [model] }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('metadata-only edits change model cache keys without changing either GLB', () => {
  const root = mkdtempSync(join(tmpdir(), 'building-cache-'));
  try {
    const item = valueFor(itemById, 'medieval_timber_post', 'item');
    const row = recipe.find(({ source }) => source === item.id);
    assert.ok(row !== undefined, `${item.id} is in the production recipe`);
    const { items: _items, ...settings } = catalogue;
    /** @param {ToolItem} source */
    const recipeOf = (source) => itemAt(loadThingRecipe([row], loadCatalogue({ ...settings, items: [source] })), 0);
    const cache = exportCache(root, 'thing', 'fixture-code');
    /**
     * The cache's account of an export, which a row with a task has.
     * @param {ToolItem} source
     */
    const exported = (source) => {
      const done = cache.export(recipeOf(source));
      assert.ok(done.entry !== undefined, `${source.id} is cached`);
      return { ...done, entry: done.entry };
    };
    const first = exported(item);
    assert.equal(first.entry.reused, false);
    const warm = exported(item);
    assert.equal(warm.entry.reused, true);
    const { building } = item;
    assert.ok(building !== undefined, `${item.id} has building metadata`);
    /** @type {ToolItem} */
    const edited = {
      ...item,
      building: {
        ...building,
        kit: { ...building.kit, revision: building.kit.revision + 1 },
        datums: { cap: { at: [0, 3, 0], normal: [0, 1, 0], up: [0, 0, -1] } },
      },
    };
    const changed = exported(edited);
    assert.equal(changed.entry.reused, false);
    assert.notEqual(first.entry.key, changed.entry.key);
    assert.deepEqual(changed.model.modelEntry.building, edited.building);
    assert.deepEqual(changed.model.glb, first.model.glb);
    assert.deepEqual(changed.model.smoothGlb, first.model.smoothGlb);
    assert.equal(exported(edited).entry.reused, true);
    assert.equal(exported(item).entry.reused, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('building authoring rejects source conversions rather than silently moving datums', () => {
  const item = itemAt(items, 0);
  const { building } = item;
  assert.ok(building !== undefined, `${item.id} has building metadata`);
  const { items: _items, ...settings } = catalogue;
  assert.deepEqual(itemBuilding(item, settings), building);
  assert.throws(() => itemBuilding({ ...item, forward: '+x' }, settings), /requires a metre/);
  assert.throws(
    () => itemBuilding(item, { ...settings, units: { ...settings.units, metresPerUnit: 0.01 } }),
    /requires a metre/,
  );
  for (const rejected of [
    { ...building, typo: 1 },
    { ...building, version: 2 },
    { ...building, layout: { kind: 'future' } },
  ]) {
    assert.throws(() => loadCatalogue({ ...settings, items: [{ ...item, building: rejected }] }));
  }
});

test('manifest discovery refuses missing building sidecars and kit files', () => {
  /** @type {ManifestModelInput & { building: NonNullable<ManifestModelInput['building']> }} */
  const model = {
    id: 'wall',
    title: 'Wall',
    kind: 'item',
    pack,
    path: 'assets/models/wall.glb',
    building: { kit: { id: 'timber', revision: 1 }, path: 'things/wall.model.json' },
  };
  const kit = { id: 'timber', revision: 1, pack, path: 'building-kits/timber.v1.json' };
  const files = [`${pack}/${model.path}`, `${pack}/${model.building.path}`, `${pack}/${kit.path}`];
  /** @param {Partial<Parameters<typeof buildManifest>[0]>} [overrides] */
  const manifest = (overrides = {}) =>
    buildManifest({ models: [model], buildingKits: [kit], files, credit, ...overrides });
  assert.deepEqual(itemAt(manifest().models, 0).building, model.building);
  assert.throws(() => manifest({ files: files.slice(0, 1) }), /not a produced file/);
  assert.throws(() => manifest({ files: files.filter((path) => !path.endsWith('.model.json')) }), /sidecar/);
  assert.throws(() => manifest({ buildingKits: [] }), /unknown building kit/);
  assert.throws(() => manifest({ buildingKits: [kit, kit] }), /duplicate building kit/);
});
