import { resolve } from 'node:path';
import { applyPoint, dot, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { isStowed, type Motion, posePoint, reflection, TURN_STOPS, transformMotion } from '@skelly/motion/motion';
import { TOWARD } from '@skelly/thing-core/motion';
import { expect, it } from 'vitest';
import { evaluateJsonnet } from '../../../jsonnet/index.mjs';
import { buildItem, itemMotion, loadCatalogue } from '../src/catalogue.ts';

const grain = 0.03125;
const reflect = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
const mirrorMotion = (motion: Motion) => transformMotion(motion, reflection(0));
const expectClose = (actual: Vec3, expected: Vec3) =>
  actual.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]!, 9));

// A one-part vehicle row of a panel on the near side, rearward of the vehicle origin, drawn and moved by the kit, with
// its motion and the box its voxels fill in the model frame. `reach` is how far the panel's outer face stands from the
// vehicle's centre plane, which the voxels need not meet.
const panel = (pins: string, motion: string, reach = 0.85) => {
  const items = JSON.parse(
    evaluateJsonnet(
      `
    local k = import 'models/vehicles/kit.libsonnet';
    local frame = import 'models/vehicles/frame.libsonnet';
    local pins = ${pins};
    frame.rows([k.compound('panel', 20, [k.box('panel', 'paint', [-1, 0, 0.8], [0, 1, ${reach}])] + pins, { paint: 'paint-silver' },
      motion=${motion}) + { title: 'Panel' }])
  `,
      resolve(import.meta.dirname, '../../..'),
    ),
  );
  const loaded = loadCatalogue({
    units: { metresPerUnit: 1, grid: 0.001, bevel: 0 },
    facets: 12,
    defaultMaterial: 'paint-silver',
    items,
  });
  const item = loaded.items[0]!;
  const built = buildItem(item, loaded, { voxelGrain: grain });
  const { defs, placed } = built.report.resolved;
  const part = item.parts[0]!.id;
  const measures = defs.get(part)!.solids.map((solid) => built.drawn.measure(part, solid));
  const extreme = (pick: typeof Math.min, bound: 'min' | 'max'): Vec3 =>
    [0, 1, 2].map((axis) => pick(...measures.map((measure) => measure[bound][axis]!))) as unknown as Vec3;
  const drawn = { min: extreme(Math.min, 'min'), max: extreme(Math.max, 'max') };
  return {
    motion: itemMotion(item, loaded, built, grain)!,
    drawn,
    place: (point: Vec3) => applyPoint(placed.get(part)!, point),
  };
};
const panelMotion = (pins: string, motion: string): Motion => panel(pins, motion).motion;

// Each pose is checked on the near part and, reflected, on its far twin.
const expectPoses = (motion: Motion, point: Vec3, poses: readonly (readonly [number, Vec3])[]) => {
  for (const [clock, expected] of poses) {
    expectClose(posePoint(motion, point, clock), expected);
    expectClose(posePoint(mirrorMotion(motion), reflect(point), clock), reflect(expected));
  }
};

it('runs a plug door out then along at one pace, and its far twin as the reflection', () => {
  const [plugOut, along] = [0.05, 1];
  const motion = panelMotion('[]', `k.motion.slide('near', ${plugOut}) + k.motion.slide('rear', ${along})`);
  // Half the clock carries the door half its whole path: all of the plug-out and the rest along the rail.
  expectPoses(
    motion,
    [-0.8, 0.5, 0],
    [
      [1, [-0.8 - plugOut, 0.5, -along]],
      [0.5, [-0.8 - plugOut, 0.5, -((plugOut + along) / 2 - plugOut)]],
    ],
  );
});

it('slides a hinged panel in its rest frame and swings the slid panel about the hinge', () => {
  // Pins on an upright line at the panel's fore edge, which in the model frame runs through x = -0.85, z = 0.
  const motion = panelMotion(
    "k.hingePins('hinge', 'y', [0, 0.2, 0.85], [0, 0.8, 0.85])",
    "k.motion.hinge(pins, 'near', 90) + k.motion.slide('rear', 0.5)",
  );
  // The panel's rear corner slides 0.5 m rearward to 1.5 m behind the hinge, and the quarter turn swings that toward near.
  expectPoses(motion, [-0.85, 0.5, -1], [[1, [-0.85 - 1.5, 0.5, 0]]]);
});

it('turns a wheel about the raked line its pins are drawn on, to its lock each way, and its far twin reflected', () => {
  // Two pins on a column raked 55 degrees from upright, its foot at the panel's middle.
  const rake = (55 * Math.PI) / 180;
  const at = (distance: number): Vec3 => [-0.5 - Math.sin(rake) * distance, 0.5 + Math.cos(rake) * distance, 0.9];
  const pin = (name: string, distance: number) =>
    `k.turned('${name}', 'paint', 'y', k.disc(0.02, -0.02, 0.02), ${JSON.stringify(at(distance))})`;
  const { motion, place } = panel(`[${pin('column_a', 0)}, ${pin('column_b', 0.3)}]`, 'k.motion.turn(pins, 1.5)');
  expect(motion.stops).toEqual(TURN_STOPS);
  const [stage] = motion.stages;
  expect(stage).toMatchObject({ kind: 'turn', lock: 540, share: 1 });
  if (stage?.kind !== 'turn') throw new Error('the wheel does not turn');
  expectClose(stage.axis.from, place(at(0)));
  expectClose(stage.axis.to, place(at(0.3)));
  // A point on the column stays put at both locks, on the near part and its far twin.
  expectPoses(motion, place(at(0.5)), [
    [1 / 3, place(at(0.5))],
    [1, place(at(0.5))],
  ]);
  // A turn and a half either way lands on the same half turn, so a point off the column stands at one place at both
  // locks, across the column from where it rests, and its far twin's at the reflection of that place.
  const off = place([-0.5, 0.5, 0.95]);
  const [first, second] = [1 / 3, 1].map((clock) => posePoint(motion, off, clock));
  expectClose(first!, second!);
  expect(Math.hypot(...first!.map((value, axis) => value - off[axis]!))).toBeGreaterThan(0.05);
  expectClose(posePoint(mirrorMotion(motion), reflect(off), 1 / 3), reflect(first!));
});

it('refuses a turn that names a direction, locks at no turn, or shares its motion', () => {
  const pin = (name: string, y: number) =>
    `k.turned('${name}', 'paint', 'y', k.disc(0.02, -0.02, 0.02), [-0.5, ${y}, 0.9])`;
  const pins = `[${pin('column_a', 0.5)}, ${pin('column_b', 0.8)}]`;
  const turn = (fields: string) => `[{ kind: 'turn', pins: ['column_a', 'column_b'], ${fields} }]`;
  expect(() => panel(pins, turn('turns: 1'))).not.toThrow();
  expect(() => panel(pins, turn("turns: 1, toward: 'up'"))).toThrow(/toward/);
  expect(() => panel(pins, turn('turns: 0'))).toThrow(/received 0/);
  expect(() => panel(pins, turn('turns: -1'))).toThrow(/received -1/);
  expect(() => panel(pins, "k.motion.turn(pins, 1) + k.motion.slide('up', 0.1)")).toThrow(/only stage/);
});

// Every turn of a lock is swept again by the swing check, so a lock is held to three turns each way; JSON has no
// Infinity, so an endless lock is the motion schema's to refuse (thing-core's schema test).
it('holds a turn to at most three turns each way, in the kit and in the row the build reads', () => {
  const pin = (name: string, y: number) =>
    `k.turned('${name}', 'paint', 'y', k.disc(0.02, -0.02, 0.02), [-0.5, ${y}, 0.9])`;
  const pins = `[${pin('column_a', 0.5)}, ${pin('column_b', 0.8)}]`;
  const turn = (fields: string) => `[{ kind: 'turn', pins: ['column_a', 'column_b'], ${fields} }]`;
  expect(() => panel(pins, 'k.motion.turn(pins, 3)')).not.toThrow();
  expect(() => panel(pins, turn('turns: 3'))).not.toThrow();
  expect(() => panel(pins, 'k.motion.turn(pins, 3.01)')).toThrow(/at most 3 turns/);
  expect(() => panel(pins, 'k.motion.turn(pins, 1e305)')).toThrow(/at most 3 turns/);
  expect(() => panel(pins, turn('turns: 3.01'))).toThrow(/received 3.01/);
  expect(() => panel(pins, turn('turns: 1e305'))).toThrow(/received 1e\+305/);
});

// The box the voxels fill in the model frame, as a grid of points to carry through the motion.
const drawnPoints = ({ drawn, place }: ReturnType<typeof panel>): Vec3[] => {
  const steps = [0, 1, 2, 3, 4];
  return steps.flatMap((i) =>
    steps.flatMap((j) =>
      steps.map((k) =>
        place(
          [i, j, k].map(
            (step, axis) => drawn.min[axis]! + (step / 4) * (drawn.max[axis]! - drawn.min[axis]!),
          ) as unknown as Vec3,
        ),
      ),
    ),
  );
};

it('hides nothing the voxels draw at rest, and nothing past their bounds once moved, on the near part and its far twin', () => {
  // An authored face between lattice planes, which the voxels draw past.
  const authored = 0.86;
  const near = panel('[]', "k.motion.slide('near', 0.4, stow=true)", authored);
  const drawn = drawnPoints(near);
  expect(Math.max(...drawn.map((point) => dot(point, TOWARD.near)))).toBeGreaterThan(authored);
  const twins = [
    { motion: near.motion, points: drawn, toward: TOWARD.near },
    { motion: mirrorMotion(near.motion), points: drawn.map(reflect), toward: TOWARD.far },
  ];
  for (const { motion, points, toward } of twins) {
    const edge = Math.max(...points.map((point) => dot(point, toward)));
    expect(points.filter((point) => isStowed(motion, point, 0))).toHaveLength(0);
    expect(points.filter((point) => isStowed(motion, point, 1)).length).toBeGreaterThan(0);
    for (const clock of [0.25, 0.5, 0.75, 1]) {
      points
        .filter((point) => !isStowed(motion, point, clock))
        .forEach((point) => expect(dot(posePoint(motion, point, clock), toward)).toBeLessThanOrEqual(edge + 1e-9));
    }
  }
});
