local params(values) = { [key]: std.toString(values[key]) for key in std.objectFields(values) };
// Shared finishes keep exposed skin continuous across separately posed parts.
local skin = 'body-skin-player';
local underwear = 'cloth-pants-player';
local arm = import 'models/measures/arm.libsonnet';
local leg = import 'models/measures/leg.libsonnet';
// A limb joint: the socket on the segment above, at the joint, faces down; the pin at the segment's own origin faces
// up, so mated the lower segment hangs straight from the joint.
local jointSocket(id, pos) = { id: id, mount: 'assembly-joint', gender: 'female', pos: pos, normal: [0, -1, 0], up: [0, 0, 1], required: true };
local jointPin(id) = { id: id, mount: 'assembly-joint', gender: 'male', pos: [0, 0, 0], normal: [0, 1, 0], up: [0, 0, 1], required: true };
local armSegment(id, massKg, finish, ports, segment={ segment: id }) = {
  id: id,
  family: 'avatarArm',
  massKg: massKg,
  params: params(arm + segment),
  paintable: ['skin'],
  finish: finish,
  ports: ports,
};
local hand = import 'models/measures/hand.libsonnet';
local fingerCount = std.length(hand.fingers);
// Each phalanx hangs from the one above it, the knuckle phalanx from the palm. The thumb is a limb of its own
// (`player_thumb`), its bones hanging likewise from its root, each from the last one's tail.
local phalanx(i, k) = armSegment(
  hand.part(hand.fingers[i], k), 0.15 / (fingerCount * hand.phalanges), { skin: skin },
  [jointPin(hand.part(hand.fingers[i], k))] + (if k + 1 < hand.phalanges then [jointSocket(hand.part(hand.fingers[i], k + 1), [0, -hand.length(i, k), 0])] else []),
  { segment: 'finger', finger: hand.fingers[i], phalanx: k },
);
local phalanxConnection(i, k) = {
  from: (if k == 0 then 'palm' else hand.part(hand.fingers[i], k - 1)) + '.' + hand.part(hand.fingers[i], k),
  to: hand.part(hand.fingers[i], k) + '.' + hand.part(hand.fingers[i], k),
};
local thumbBone(k) = armSegment(
  hand.thumbPart(k), 0.05 / hand.thumbBones, { skin: skin },
  (if k == 0 then [] else [jointPin(hand.thumbPart(k))]) + (if k + 1 < hand.thumbBones then [jointSocket(hand.thumbPart(k + 1), hand.thumbTail(k))] else []),
  { segment: 'thumb', phalanx: k, tail: hand.thumbTail(k) },
);
local thumbConnection(k) = {
  from: hand.thumbPart(k - 1) + '.' + hand.thumbPart(k),
  to: hand.thumbPart(k) + '.' + hand.thumbPart(k),
};
local legSegment(id, massKg, finish, ports) = {
  id: id,
  family: 'avatarLeg',
  massKg: massKg,
  params: params(leg { segment: id }),
  paintable: ['skin'],
  finish: finish,
  ports: ports,
};
local foot = { skin: skin };
local bust = import 'models/measures/bust.libsonnet';
local band = import 'models/head-band.libsonnet';
local girdle = (import 'models/girdle.libsonnet')(bust);
// The shoulder joint on the figure's `side`, 1 its left.
local shoulder(side) = { part: 'torso', at: [side * girdle.deltoid.x, girdle.deltoid.y, girdle.deltoid.z] };
// The clavicle's joint on the figure's `side`, 1 its left.
local clavicleJoint(side) = [side * bust.joints.clavicle[0], bust.joints.clavicle[1], bust.joints.clavicle[2]];
// The torso and the clavicles are cut where the clavicles lift the girdle, so the shoulder comes forward on its own.
// The bust's params hide the measure, so it is shown by `:::`.
local clavicleCut = { clavicleCut::: bust.clavicleCut };
local bustSegment(id, massKg, finish, ports, given={}) = {
  id: id,
  family: 'bust',
  massKg: massKg,
  params: params(girdle.bustParams { segment: id, hairRing: band.hairRing } + given),
  paintable: [slot for slot in ['skin', 'hair', 'underwear'] if std.objectHas(finish, slot)],
  finish: finish,
  ports: ports,
};
// The head stands on the neck: the socket on the torso faces up and the pin at the head's origin faces down.
local neckSocket(pos) = jointSocket('head', pos) { normal: [0, 1, 0] };
local neckPin = jointPin('head') { normal: [0, -1, 0] };
[
  {
    id: 'player_bust',
    title: 'Player bust',
    exportMass: 'parts',
    taxonomy: { category: 'body-parts', tags: { material: ['flesh'] } },
    voxelGrain: bust.voxelGrain,
    // The head is its own part so a stance lifts it about the neck's top while the torso leans; the head mates to
    // the torso there, so the whole stands exactly as one piece would.
    parts: [
      bustSegment('torso', 23, { skin: skin }, [jointSocket('pelvis', [0, 0, 0]), jointSocket('neck', [0, 0, 0])], clavicleCut),
      bustSegment('pelvis', 7, { underwear: underwear }, [jointPin('pelvis')]),
      bustSegment('neck', 1, { skin: skin }, [jointPin('neck'), neckSocket([0, bust.joints.head[1], 0])]),
      bustSegment('head', 5, { skin: skin, hair: 'body-hair', eye: 'body-eye', white: 'body-eye-white', mouth: 'body-mouth' }, [neckPin]),
    ],
    connections: [
      { from: 'neck.head', to: 'head.head' },
      { from: 'torso.pelvis', to: 'pelvis.pelvis' },
      { from: 'torso.neck', to: 'neck.neck' },
    ],
    // The pivots code poses from: the spine, the neck where the torso meets the head and the head's own pivot above
    // it, each at the bust's joint, a clavicle at each clavicle's joint, a shoulder at each deltoid cap's centre and a
    // hip at the leg's hip joint. Left is the figure's left, +x. The brow, where the hair meets the face, is where a
    // hat's brim sits (models/dressing.libsonnet). The head frame is where the game hangs band-fitted head gear, on the
    // centre line `headFrameRise` above the head's joint; the build holds it to the frame the gear is fitted in
    // (models/head-band.libsonnet, `frame`; tools/strap-fit.mjs, `frameFindings`).
    anchors: {
      spine: { part: 'torso', at: bust.joints.spine },
      neck: { part: 'neck', at: bust.joints.neck },
      head: { part: 'neck', at: bust.joints.head },
      head_frame: { part: 'head', at: [0, bust.headFrameRise, 0] },
      brow: { part: 'head', solid: 'hair-0', fraction: [0.5, 0, 0.5] },
      eye_left: { part: 'head', solid: 'left-eye', fraction: [0.5, 0.5, 1] },
      eye_right: { part: 'head', solid: 'right-eye', fraction: [0.5, 0.5, 1] },
      clavicle_left: { part: 'torso', at: clavicleJoint(1) },
      clavicle_right: { part: 'torso', at: clavicleJoint(-1) },
      shoulder_left: shoulder(1),
      shoulder_right: shoulder(-1),
      hip_left: { part: 'pelvis', at: leg.hip },
      hip_right: { part: 'pelvis', at: [-leg.hip[0], leg.hip[1], leg.hip[2]] },
    },
  },
  {
    id: 'player_clavicle',
    title: 'Player clavicle',
    exportMass: 'parts',
    taxonomy: { category: 'body-parts', tags: { material: ['flesh'] } },
    voxelGrain: bust.voxelGrain,
    // The right shoulder girdle the clavicle lifts off the torso, the left its mirror: the slope beyond the neck's foot
    // and the deltoid, drawn about the clavicle's joint, so it turns there as the shoulder comes forward or rises.
    parts: [
      bustSegment('clavicle', 1, { skin: skin }, [], clavicleCut { segment: 'clavicle_r', origins: { clavicle_r: clavicleJoint(-1) } }),
    ],
    connections: [],
    // The pivot code poses from: the clavicle's joint, sitting at the bust's clavicle anchor.
    anchors: {
      clavicle: { part: 'clavicle', at: [0, 0, 0] },
    },
  },
  {
    id: 'player_arm',
    title: 'Player arm',
    exportMass: 'parts',
    taxonomy: { category: 'body-parts', tags: { material: ['flesh'] } },
    voxelGrain: bust.voxelGrain,
    // One segment per part so the first-person view bends the arm at its joints; each segment is drawn about its
    // own joint and mates to the segment above it there, so the whole hangs exactly as one piece would.
    parts: [
      armSegment('upper', 1.9, { skin: skin }, [jointSocket('elbow', arm.upperBone)]),
      armSegment('fore', 1.1, { skin: skin }, [jointPin('elbow'), jointSocket('wrist', arm.foreBone)]),
      armSegment('palm', 0.3, { skin: skin }, [
        jointPin('wrist'),
      ] + [jointSocket(hand.part(hand.fingers[i], 0), hand.knuckle(i)) for i in std.range(0, fingerCount - 1)]),
    ] + [phalanx(i, k) for i in std.range(0, fingerCount - 1) for k in std.range(0, hand.phalanges - 1)],
    connections: [
      { from: 'upper.elbow', to: 'fore.elbow' },
      { from: 'fore.wrist', to: 'palm.wrist' },
    ] + [phalanxConnection(i, k) for i in std.range(0, fingerCount - 1) for k in std.range(0, hand.phalanges - 1)],
    // The pivots code poses from: the shoulder the arm hangs from, sitting at the bust's shoulder anchor, each joint
    // below it, the root the thumb hangs from and the grip a held item sits at in the palm.
    anchors: {
      shoulder: { part: 'upper', at: [0, 0, 0] },
      elbow: { part: 'upper', at: arm.upperBone },
      wrist: { part: 'fore', at: arm.foreBone },
      knuckles: { part: 'palm', solid: 'palm', fraction: [0.5, 0, 0.5] },
      thumb_root: { part: 'palm', at: hand.thumbRoot },
      // The palm's y runs from the knuckles (0) to the wrist (1).
      grip: { part: 'palm', solid: 'palm', fraction: [0.5, 1 - hand.fistShare, 0.5] },
    },
  },
  {
    id: 'player_thumb',
    title: 'Player thumb',
    exportMass: 'parts',
    taxonomy: { category: 'body-parts', tags: { material: ['flesh'] } },
    voxelGrain: bust.voxelGrain,
    // The right thumb hanging from its root as the arm hangs from the shoulder, a part per bone. The doll rests it
    // turned on the hand (models/dolls/player/doll.libsonnet), since it runs askew of the arm's axes and a part is
    // drawn square to its model's: in the arm's model its lean could only be a stair of steps.
    parts: [thumbBone(k) for k in std.range(0, hand.thumbBones - 1)],
    connections: [thumbConnection(k) for k in std.range(1, hand.thumbBones - 1)],
    // The pivot code poses from: the thumb's root, sitting at the arm's thumb root anchor.
    anchors: {
      thumb_root: { part: hand.thumbPart(0), at: [0, 0, 0] },
    },
  },
  {
    id: 'player_leg',
    title: 'Player leg',
    exportMass: 'parts',
    taxonomy: { category: 'body-parts', tags: { material: ['flesh'] } },
    voxelGrain: bust.voxelGrain,
    // One segment per part so a stance bends the leg at the knee, the ankle and the ball, where the toes bend; each
    // segment is drawn about its own joint and mates to the segment above it there, so the whole stands exactly as one
    // piece would.
    parts: [
      legSegment('thigh', 7, { skin: skin }, [jointSocket('knee', leg.thighBone)]),
      legSegment('shin', 3, { skin: skin }, [jointPin('knee'), jointSocket('ankle', leg.shinBone)]),
      legSegment('foot', 0.8, foot, [jointPin('ankle'), jointSocket('ball', leg.footBone)]),
      legSegment('ball', 0.2, foot, [jointPin('ball')]),
    ],
    connections: [
      { from: 'thigh.knee', to: 'shin.knee' },
      { from: 'shin.ankle', to: 'foot.ankle' },
      { from: 'foot.ball', to: 'ball.ball' },
    ],
    // The pivots code poses from: the hip the leg hangs from and strides about, sitting at the bust's hip anchor, and
    // each joint below it.
    anchors: {
      hip: { part: 'thigh', at: [0, 0, 0] },
      knee: { part: 'thigh', at: leg.thighBone },
      ankle: { part: 'shin', at: leg.shinBone },
      ball: { part: 'foot', at: leg.footBone },
    },
  },
]
