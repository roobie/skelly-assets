import { expect, it } from 'vitest';
import { evaluateJsonnet } from '../../../jsonnet/index.mjs';

type Vec = [number, number, number];
type Plane = { normal: Vec; offset: number };
type Piece = { id: string; clip: Plane[] };

const sweep = (points: Vec[], r: number | number[], sides = 8): Piece[] =>
  JSON.parse(
    evaluateJsonnet(
      `(import 'packages/thing-authoring-tool/compound.libsonnet').sweptTube('tube', 'body', ${JSON.stringify(points)}, ${JSON.stringify(r)}, ${sides})`,
    ),
  );

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];

it('mitres a bend on one plane the two runs share, each keeping its own side of it', () => {
  const pieces = sweep(
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0.5, 1],
    ],
    0.1,
  );
  expect(pieces.map((piece) => piece.id)).toEqual(['tube-0', 'tube-1']);
  const end = pieces[0]!.clip.at(-1)!;
  const start = pieces[1]!.clip.at(-2)!;
  start.normal.forEach((value, axis) => expect(value).toBeCloseTo(-end.normal[axis]!, 12));
  expect(start.offset).toBeCloseTo(-end.offset, 12);
});

it('carries its faces through a bend out of level, so each face meets its twin on the mitre', () => {
  const joint: Vec = [1, 0, 0];
  const pieces = sweep([[0, 0, 0], joint, [1.2, 1, 0.3]], 0.1);
  const mitre = pieces[0]!.clip.at(-1)!.normal;
  const onMitre = (normal: Vec) => sub(normal, scale(mitre, dot(normal, mitre)));
  const [before, after] = pieces.map((piece) => piece.clip.slice(0, -2));
  before!.forEach((face, k) => {
    const twin = after![k]!;
    onMitre(face.normal).forEach((value, axis) => expect(value).toBeCloseTo(onMitre(twin.normal)[axis]!, 12));
    expect(face.offset - dot(face.normal, joint)).toBeCloseTo(twin.offset - dot(twin.normal, joint), 12);
  });
});

it('meets each radius of a taper at its own end of the run', () => {
  const a: Vec = [0, 0, 0];
  const b: Vec = [0.3, 0.4, 1.2];
  const [piece] = sweep([a, b], [0.2, 0.1]);
  const along = scale(sub(b, a), 1 / Math.hypot(...sub(b, a)));
  const faces = piece!.clip.slice(0, -2);
  expect(faces).toHaveLength(8);
  for (const { normal, offset } of faces) {
    // The face's distance from the axis at a point on it, measured square to the axis.
    const across = Math.hypot(...sub(normal, scale(along, dot(normal, along))));
    expect((offset - dot(normal, a)) / across).toBeCloseTo(0.2, 12);
    expect((offset - dot(normal, b)) / across).toBeCloseTo(0.1, 12);
  }
});

it('refuses a chain it cannot sweep, naming the tube', () => {
  expect(() =>
    sweep(
      [
        [0, 0, 0],
        [0, 0, 0],
        [1, 0, 0],
      ],
      0.1,
    ),
  ).toThrow(/swept tube tube: repeats a point/);
  expect(() =>
    sweep(
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0, 0.1],
      ],
      0.1,
    ),
  ).toThrow(/swept tube tube: bends past 140 degrees/);
  expect(() =>
    sweep(
      [
        [0, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 1],
      ],
      0.1,
    ),
  ).toThrow(/swept tube tube: run 0 is too short/);
  expect(() => sweep([[0, 0, 0]], 0.1)).toThrow(/swept tube tube: needs at least two points/);
  expect(() =>
    sweep(
      [
        [0, 0, 0],
        [1, 0, 0],
      ],
      [0.1],
    ),
  ).toThrow(/swept tube tube: has 1 radii for 2 points/);
});
