/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Gltf } from '../glb.mjs' */
/** @import { ModelSite } from '../placements.mjs' */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { glbJson } from '../glb.mjs';
import {
  nodeWorlds,
  openingFrameDifferences,
  openingNodeFrames,
  placeFrame,
  treeOpeningFrameFindings,
} from '../openingFrames.mjs';
import { loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { exportItem } from '../packages/thing-authoring-tool/src/exports.ts';
import { MATERIALS } from '../packages/thing-core/src/materials.ts';
import { itemAt } from './itemAt.mjs';

const material = Object.keys(MATERIALS)[0] ?? '';
/** @param {readonly number[]} a @param {readonly number[]} b @param {string} what */
const near = (a, b, what) => {
  assert.equal(a.length, b.length, what);
  for (const [axis, v] of a.entries())
    assert.ok(Math.abs(v - (b[axis] ?? Number.NaN)) < 1e-6, `${what}: [${a}] vs [${b}]`);
};
const joint = (
  /** @type {string} */ id,
  /** @type {'male' | 'female'} */ gender,
  /** @type {number} */ y,
  /** @type {number[]} */ up,
) => ({
  id,
  mount: 'fixture-joint',
  gender,
  pos: [0, y, 0],
  normal: [0, gender === 'male' ? -1 : 1, 0],
  up,
  required: true,
});
const opening = {
  mount: 'opening',
  gender: 'female',
  envelope: { min: [-0.01, -0.01, -0.01], max: [0, 0.01, 0.01] },
  required: false,
};
const door = { ...opening, id: 'door', pos: [0.03, 0, 0], normal: [1, 0, 0], up: [0, 1, 0] };
// A hatch whose exit is its frame's own z, on a part the connection turns and moves, so a node chain that drops its
// parent's turn or shift, or an exit left unturned, places it elsewhere.
const hatch = { ...opening, id: 'hatch', pos: [0, 0.04, 0], normal: [0, 1, 0], up: [1, 0, 0], exit: [0, 0, -1] };
const authoredExit = [0, 0, -1];
const filler = {
  ...opening,
  id: 'cap',
  mount: 'filler',
  pos: [-0.03, 0, 0],
  normal: [-1, 0, 0],
  up: [0, 1, 0],
  envelope: { min: [0, -0.01, -0.01], max: [0.25, 0.01, 0.01] },
};

const settings = { units: { metresPerUnit: 1, grid: 0.001, bevel: 0 }, facets: 12, defaultMaterial: material };
const part = (/** @type {string} */ id, /** @type {object[]} */ ports) => ({
  id,
  family: 'cylinder',
  params: { radius: '0.03', height: '0.02' },
  massKg: 0.2,
  finish: { body: material },
  ports,
});
const loaded = loadCatalogue({
  ...settings,
  items: [
    {
      id: 'fixture',
      title: 'Fixture',
      exportMass: 'parts',
      parts: [
        part('lower', [joint('top', 'female', 0.02, [0, 0, 1]), door, filler]),
        part('upper', [joint('bottom', 'male', 0, [1, 0, 0]), hatch]),
      ],
      connections: [{ from: 'lower.top', to: 'upper.bottom' }],
    },
  ],
});
const exported = exportItem(
  itemAt(loaded.items, 0),
  loaded,
  { id: 'fixture', file: 'assets/models/fixture.glb' },
  { voxelGrain: 0.002 },
);
/** @type {Gltf} */
const gltf = glbJson(Buffer.from(exported.glb));
const entry = exported.modelEntry;
const metadataOf = (/** @type {string} */ id) => {
  const port = gltf.nodes.find(({ extras }) => extras?.port?.id === id)?.extras?.port;
  assert.ok(port, `${id} has a port node`);
  return port;
};
/** @type {ModelSite} */
const nearTwin = { id: 'near', part: 'fixture', at: [0.5, 0, 0] };
/** @type {ModelSite} */
const farTwin = { id: 'far', part: 'fixture', at: [0.5, 0, 0], mirror: true };

test('the node chain to an opening port places it where the writer recorded it, on a part the connection turned and moved', () => {
  const frames = openingNodeFrames(gltf);
  for (const [id, node] of [
    ['door', 'lower.door'],
    ['hatch', 'upper.hatch'],
  ]) {
    const { frame } = metadataOf(node ?? '');
    const found = frames.get(id ?? '');
    assert.ok(found, `${id} has a frame`);
    near(found.position, frame.position, `${id} origin`);
    near(found.normal, frame.normal, `${id} normal`);
    near(found.up, frame.up, `${id} up`);
  }
  const upper = gltf.nodes.findIndex(({ extras }) => extras?.part === 'upper');
  const world = nodeWorlds(gltf)[upper];
  assert.ok(
    world?.t.some((v) => Math.abs(v) > 1e-3),
    'the fixture moves the hatch part, so a chain that dropped the shift would fail',
  );
});

test("a hatch's exit is its authored exit turned once through its owning part", () => {
  const upper = gltf.nodes.findIndex(({ extras }) => extras?.part === 'upper');
  const r = nodeWorlds(gltf)[upper]?.r ?? [];
  const expected = [0, 1, 2].map((row) =>
    [0, 1, 2].reduce((sum, k) => sum + (r[3 * row + k] ?? 0) * (authoredExit[k] ?? 0), 0),
  );
  assert.notDeepEqual(expected, authoredExit, 'the part is turned, so an unturned exit differs');
  near(metadataOf('upper.hatch').exit ?? [], expected, 'extras exit');
  near(entry.openings?.find(({ id }) => id === 'hatch')?.exit ?? [], expected, 'sidecar exit');
});

test('a far twin places an opening reflected across the vehicle, its normal turned with it', () => {
  const placed = placeFrame(farTwin, { position: [0.03, 0.1, 0.2], normal: [1, 0, 0], up: [0, 1, 0] });
  near(placed.position, [0.5 - 0.03, 0.1, 0.2], 'origin');
  near(placed.normal, [-1, 0, 0], 'normal');
  near(placed.up, [0, 1, 0], 'up');
});

test('the sidecar and the GLB place every opening of the fixture alike, at a site and at its far twin', () => {
  for (const site of [nearTwin, farTwin])
    assert.deepEqual(openingFrameDifferences({ gltf, entry, site, where: 'fixture' }), []);
});

test('a sidecar frame that departs from its port node is reported with the axis it departs on', () => {
  const [first, ...rest] = entry.openings ?? [];
  assert.ok(first);
  const moved = {
    ...first,
    frame: {
      ...first.frame,
      position: /** @type {Vec3} */ ([
        first.frame.position[0] + 0.01,
        first.frame.position[1],
        first.frame.position[2],
      ]),
    },
  };
  const found = openingFrameDifferences({
    gltf,
    entry: { ...entry, openings: [moved, ...rest] },
    site: farTwin,
    where: 'fixture',
  });
  assert.equal(found.length, 1);
  assert.match(found[0] ?? '', new RegExp(`fixture\\.${first.id}: origin places`));
  const stray = { ...first, id: 'ghost' };
  assert.match(
    openingFrameDifferences({ gltf, entry: { ...entry, openings: [stray] }, site: farTwin, where: 'fixture' })[0] ?? '',
    /ghost: the GLB has no port node/,
  );
});

test('a filler reaches the sidecar and is held to its port node, on a part that has no opening too', () => {
  const [first] = entry.fillers ?? [];
  assert.equal(first?.id, 'cap');
  const stray = { gltf, entry: { fillers: [{ ...first, id: 'ghost' }] }, site: nearTwin, where: 'fixture' };
  assert.match(openingFrameDifferences(stray).join('\n'), /fixture\.ghost: the GLB has no port node/);
  // A tank has a filler and no doorway, so the walk of a built tree must not pass over it.
  const tree = mkdtempSync(join(tmpdir(), 'filler-frames-'));
  try {
    for (const [file, content] of /** @type {const} */ ([
      ['things/fixture.model.json', JSON.stringify(stray.entry)],
      ['assets/models/fixture.glb', Buffer.from(exported.glb)],
      ['vehicles/car.placements.json', JSON.stringify({ sites: [nearTwin] })],
    ])) {
      mkdirSync(dirname(join(tree, file)), { recursive: true });
      writeFileSync(join(tree, file), content);
    }
    assert.match(treeOpeningFrameFindings(tree).join('\n'), /car\/near\.ghost: the GLB has no port node/);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
});

test('a port node that no root of the active scene reaches has no frame, so its opening is reported missing', () => {
  const index = gltf.nodes.findIndex(({ extras }) => extras?.port?.id === 'lower.door');
  const detached = {
    ...gltf,
    nodes: gltf.nodes.map((node) =>
      node.children?.includes(index) ? { ...node, children: node.children.filter((child) => child !== index) } : node,
    ),
  };
  assert.equal(nodeWorlds(detached)[index], undefined);
  assert.equal(openingNodeFrames(detached).has('door'), false);
  assert.match(
    openingFrameDifferences({ gltf: detached, entry, site: nearTwin, where: 'fixture' }).join('\n'),
    /fixture\.door: the GLB has no port node/,
  );
});
