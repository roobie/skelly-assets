import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

/**
 * Evaluates `expression` with worn-fit as `fit` and `drum(radius, foot, top)`, the plan of a closed upright drum
 * drawn at a stretch, as `planOf` takes it.
 * @param {string} expression
 */
const evaluate = (expression) =>
  JSON.parse(
    evaluateJsonnet(`
      local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
      local drum(radius, foot, top) = function(f) fit.profilePlan([[f.y(foot), f.r(radius)], [f.y(top), f.r(radius)]], closed=true);
      ${expression}`),
  );
const grain = 0.004;

test('a piece roomy enough already is drawn as authored', () => {
  const f = evaluate(`local f = fit.headStretch(fit.sight([0.19, 0.21]), drum(0.3, -0.2, 0.6), [-0.2, 0.6], ${grain});
    [f.across, f.up, f.down]`);
  assert.deepEqual(f, [1, 1, 1]);
});

test('a tight piece is stretched until it holds the head', () => {
  const [across, up, down, holds] = evaluate(`
    local seat = fit.sight([0.19, 0.21]);
    local f = fit.headStretch(seat, drum(0.11, 0, 0.3), [0, 0.3], ${grain});
    local points = fit.headPoints(seat, fit.headSlack(${grain}));
    [f.across, f.up, f.down, fit.holdsPoints(drum(0.11, 0, 0.3)(fit.stretch(seat.y, f.across, f.up, f.down)), points.above + points.below)]`);
  assert.ok(across > 1, `across ${across}`);
  assert.ok(up > 1, `up ${up}`);
  assert.equal(down, 1);
  assert.equal(holds, true);
});

test('a piece closed round the whole head reaches under the chin, standing on its foot as authored', () => {
  const [down, foot, underChin] = evaluate(`
    local f = fit.headStretch(fit.sight([0.19, 0.21]), drum(0.2, 0.1, 0.6), [0.1, 0.6], ${grain});
    [f.down, f.y(0.1), f.underChin]`);
  assert.ok(down > 1, `down ${down}`);
  assert.ok(Math.abs(foot - 0.1) < 1e-9, `foot at ${foot}`);
  assert.ok(foot <= underChin, `foot ${foot} above ${underChin}`);
});

test('a raised piece draws its slit over the eyes and its brow anchor at the hairline above them', () => {
  // The bust draws its eyes `eyeShare` up its head and its brow anchor at the foot of its hair, `hairCover` under the
  // head's top (bust.ts, avatar.libsonnet), so the brow stands that far over the eyes.
  const [slitMiddle, slitWidth, browOverSlit, browOverEyes] = evaluate(`
    local bust = import 'models/measures/bust.libsonnet';
    local f = fit.headStretch(fit.sight([0.19, 0.21]), drum(0.2, 0.1, 0.6), [0.1, 0.6], ${grain}), slit = f.band([0.19, 0.21]);
    [(slit[0] + slit[1]) / 2, slit[1] - slit[0], f.brow[1] - (slit[0] + slit[1]) / 2, bust.headHeight * (1 - bust.eyeShare) - bust.hairCover]`);
  assert.ok(Math.abs(slitWidth - 0.02) < 1e-9, `slit ${slitWidth} tall`);
  assert.ok(slitMiddle > 0.2, `slit raised with the foot, at ${slitMiddle}`);
  assert.ok(Math.abs(browOverSlit - browOverEyes) < 1e-9, `brow ${browOverSlit} over the slit`);
});

test('a cap seated by its rim holds the head above the rim only', () => {
  const [down, rim, underRim] = evaluate(`
    local cap(f) = fit.profilePlan([[f.y(0), f.r(0.1)], [f.y(0.12), f.r(0.1)]]);
    local f = fit.headStretch({ y: 0, at: 'brow' }, cap, [0, 0.12], ${grain});
    [f.down, f.y(0) - f.base, cap(f)(-0.01)]`);
  assert.equal(down, 1);
  assert.ok(Math.abs(rim - evaluate('fit.headroom(0).brow')) < 1e-9, `rim at ${rim}`);
  assert.equal(underRim, null);
});

test('a run crossing the seat is solved above and below together', () => {
  // A cone narrowing upward through the seat: the deeper its foot is drawn, the narrower it stands above the seat, so
  // the stretch above solved with the foot as authored no longer holds once the foot is drawn down.
  const [apartUp, up, down, holds] = evaluate(`
    local seat = fit.sight([0.19, 0.21]);
    local cone(f) = fit.profilePlan(f.path([[0.1, 0.16], [0.34, 0.08]]), closed=true);
    local f = fit.headStretch(seat, cone, [0.1, 0.34], ${grain});
    local points = fit.headPoints(seat, fit.headSlack(${grain}));
    local apartUp = [g for g in std.range(256, 512) if fit.holdsPoints(cone(fit.stretch(seat.y, f.across, g / 256, 1)), points.above)][0] / 256;
    [apartUp, f.up, f.down, fit.holdsPoints(cone(fit.stretch(seat.y, f.across, f.up, f.down)), points.above + points.below)]`);
  assert.ok(down > 1, `down ${down}`);
  assert.ok(up - apartUp > 0.01, `up ${up}, ${apartUp} solved with the foot as authored`);
  assert.equal(holds, true);
});

test('a piece whose halves cannot hold the head together is refused', () => {
  assert.throws(
    () =>
      evaluate(`
        local seat = fit.sight([0.19, 0.21]);
        // Above the seat it holds the head only while the piece below is as authored; below, only once it is not.
        local plan(f) = function(y) fit.roundPlan(if (y > seat.y) == (f.down > 1) then 0 else 1);
        fit.headStretch(seat, plan, [0, 0.3], ${grain}).up`),
    /each solved against the other, still does not hold the head/,
  );
});

test('the ears and the nose are held where they stand off the head, not round the whole plan', () => {
  const [front, side, nose, ear, faceFront, faceSide] = evaluate(`
    local bust = import 'models/measures/bust.libsonnet';
    local head = fit.headroom(0), room = fit.headSlack(${grain});
    local points = fit.headPoints({ y: head.eyes, at: 'eyes' }, room), all = points.above + points.below;
    local most(qs, i) = std.foldl(std.max, [std.abs(q[i]) for q in qs], 0);
    local nearEyes = [q for q in all if std.abs(q[1] - head.eyes) < 0.06];
    [
      most(all, 2), most(all, 0), bust.headDepth / 2 + bust.noseOut + room, bust.headWidth / 2 + bust.earOut + room,
      // How far the head's plans reach at the eyes, ears and nose left out: at their front, and to either side.
      most([q for q in nearEyes if std.abs(q[0]) < 0.001], 2), most([q for q in nearEyes if std.abs(q[2]) < 0.001], 0),
    ]`);
  assert.ok(Math.abs(front - nose) < 1e-9, `front ${front}`);
  assert.ok(Math.abs(side - ear) < 1e-9, `side ${side}`);
  assert.ok(faceFront < nose && faceSide < ear, `face ${faceFront}, ${faceSide}`);
});

test('the ring of hair the bust draws over the hairline is held where it stands', () => {
  const [held, front] = evaluate(`
    local headBand = import 'models/head-band.libsonnet';
    local head = fit.headroom(0), room = fit.headSlack(${grain});
    local points = fit.headPoints({ y: head.brow, at: 'brow' }, room), all = points.above + points.below;
    local ringFront = std.foldl(std.max, [row[1] for row in headBand.hairRing.rows], 0);
    [std.foldl(std.max, [q[2] for q in all if q[1] > head.brow && q[1] < head.brow + 0.03], 0), ringFront + room]`);
  assert.ok(Math.abs(held - front) < 1e-9, `held to ${held}, the ring's front ${front}`);
});

test('a piece that cannot hold the head however far it is stretched is refused', () => {
  assert.throws(
    () => evaluate(`fit.headStretch(fit.sight([0.19, 0.21]), drum(0.03, 0, 0.3), [0, 0.3], ${grain}).across`),
    /cannot hold the head/,
  );
});

test('a stretch moves a detail with its middle, keeping its size, and reads its heights back', () => {
  const [band, middle, unY] = evaluate(`
    local s = fit.stretch(0.2, 1.3, 1.5, 1.2) { lift: 0.04 };
    [s.band([0.25, 0.27]), s.y(0.26), [s.unY(s.y(v)) for v in [0.05, 0.2, 0.31]]]`);
  assert.ok(Math.abs(band[1] - band[0] - 0.02) < 1e-9, `band ${band}`);
  assert.ok(Math.abs((band[0] + band[1]) / 2 - middle) < 1e-9, `band ${band} about ${middle}`);
  for (const [i, v] of [0.05, 0.2, 0.31].entries()) assert.ok(Math.abs(unY[i] - v) < 1e-9, `${v} read back ${unY[i]}`);
});

test("a dome's inside is where compound draws it", () => {
  const misses = evaluate(`
    local h = import 'packages/thing-authoring-tool/compound.libsonnet';
    local d = h.dome('d', 's', 0.12, 0.09, 0.006, origin=[0, 0.2, 0]), inner = d.profile[9:18];
    [std.abs(fit.domeInside(0.12, 0.09, 0.006, 0.2, 0.2 + p[0]) - p[1]) for p in inner]`);
  assert.ok(Math.max(...misses) < 1e-9, `misses ${misses}`);
});

test("an arc's wall runs through the inside corners compound draws its crescent with", () => {
  const misses = evaluate(`
    local h = import 'packages/thing-authoring-tool/compound.libsonnet';
    local wall = fit.arcWall(0.1, -40, 80, 6, 0.2, 0.3, 0.01), drawn = h.crescent('c', 's', 0.1, 0.106, -40, 80, 6, 0.2, 0.3, 0, 0.01);
    // A crescent's segment i runs outside from corner i to i + 1, then inside back from i + 1 to i, each [z, x].
    local inside = [[q[1], q[0]] for q in [drawn[0].profile[3]] + [s.profile[2] for s in drawn]];
    [std.abs(wall.corners[i][k] - inside[i][k]) for i in std.range(0, 6) for k in [0, 1]]
    + [std.abs(wall.y[0] - s.start) + std.abs(wall.y[1] - s.end) for s in drawn]`);
  assert.ok(Math.max(...misses) < 1e-9, `misses ${misses}`);
});

test("a flat side of an arc comes in to the chord's share of its radius", () => {
  const [mid, share] = evaluate(`
    local c = fit.arcWall(0.1, 0, 90, 3, 0, 1).corners, m = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
    [std.sqrt(m[0] * m[0] + m[1] * m[1]), 0.1 * fit.chord(90, 3)]`);
  assert.ok(Math.abs(mid - share) < 1e-9, `${mid} against ${share}`);
});

test('a plan of walls holds what its nearest wall closes, and none of the head where no wall stands', () => {
  const [held, outside, prowTip, pastProw, behindVisor, above, ellipse] = evaluate(`
    local back = fit.arcWall(0.1, 90, 270, 12, 0, 0.3);
    local prow = fit.wall([0, 0.3], [[0.1, 0], [0, 0.15], [-0.1, 0]]);
    local visor = fit.arcWall(0.08, -60, 60, 8, 0.1, 0.2);
    local plan = fit.wallsPlan([back, prow, visor]);
    [
      plan(0.05)([0.05, -0.05]), plan(0.05)([0.12, -0.02]), plan(0.05)([0, 0.14]), plan(0.05)([0.06, 0.1]),
      plan(0.15)([0, 0.1]), plan(0.3), [fit.ellipsePlan(0.1, 0.12, 0.01)(q) for q in [[0, 0.125], [0, -0.115], [0.09, 0.07]]],
    ]`);
  assert.equal(held, true);
  assert.equal(outside, false);
  assert.equal(prowTip, true);
  assert.equal(pastProw, false);
  assert.equal(behindVisor, false);
  assert.equal(above, null);
  assert.deepEqual(ellipse, [true, false, false]);
});

test('an open plan of walls holds what a gap between them leaves clear', () => {
  const [closedGap, openGap, openPast] = evaluate(`
    local walls = [fit.arcWall(0.1, -60, 60, 8, 0, 0.3), fit.arcWall(0.1, 120, 240, 8, 0, 0.3)];
    [fit.wallsPlan(walls)(0.1)([0.2, 0]), fit.wallsPlan(walls, open=true)(0.1)([0.2, 0]), fit.wallsPlan(walls, open=true)(0.1)([0, 0.2])]`);
  assert.equal(closedGap, false);
  assert.equal(openGap, true);
  assert.equal(openPast, false);
});

test('a plan of solids holds what lies in a box or a clipped prism', () => {
  const held = evaluate(`
    local h = import 'packages/thing-authoring-tool/compound.libsonnet';
    local box = h.box('b', 's', [-0.1, 0, -0.1], [0.1, 0.2, 0.1]);
    local wedge = h.prism('w', 's', 'x', [[0.2, -0.1], [0.2, 0.1], [0.3, 0]], -0.05, 0.05);
    local cut = h.box('c', 's', [-0.1, 0.3, -0.1], [0.1, 0.4, 0.1]) + { clip: [{ normal: [1, 0, 0], offset: 0 }] };
    local plan = fit.solidsPlan([box, wedge, cut]);
    [plan(0.1)([0.05, 0.05]), plan(0.1)([0.15, 0]), plan(0.25)([0, 0]), plan(0.25)([0, 0.08]), plan(0.25)([0.08, 0]),
     plan(0.35)([-0.05, 0]), plan(0.35)([0.05, 0])]`);
  assert.deepEqual(held, [true, false, true, false, false, true, false]);
});
