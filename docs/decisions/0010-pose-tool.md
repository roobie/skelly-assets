---
read_if:
  - posing the doll, writing a pose file or a pose fixture under models/poses
  - changing the doll's rig, its joint limits, its reach poles or which side limits are written for
  - choosing an IK solver or an inverse-kinematics library for the doll or a mob
  - wondering why the doll poses with mobgen's joint and pose maths, or why the showcase ships mobgen's core
  - posing a hand's fingers, holding an item by a grip socket, or sharing a solver with mobgen
  - changing the press check's key frames or why its pose files are generated
  - timing the press check's key frames, or why a clip's keys can stand unevenly
  - authoring the doll's melee stances or strikes, or why their clips are baked in joint space
---

# 10. The doll poses on mobgen's bone model with its own small solver

## Context

The showcase drew the doll only worn-still, from dressing sites. Reviewing a wearable in a pose, authoring a pose or a
clip for the player, and probing where a body shows through its clothes all need the doll to bend at its joints
within limits, from a file as well as by hand. mobgen already has a bone and pose model with joint frames and
limits, and the game reads mob clips in that model's frame format; a second model for the doll would be a second
format to read and a second set of maths to keep in step.

## Decision

**One rig model.** The doll's rig is content, `models/dolls/player/rig.libsonnet`, in mobgen's bone shape, one bone per doll
part, named as mobgen names the player's bones. `tools/dollRig.mjs`, `dollRig`, reads each pivot from the built doll,
so the rig follows the avatar's models and anchors without copying their numbers. Limits are written once, for the
reference side, and mirrored, so a mirrored pose is the same pose with twist and abduction negated. A pose file names
the rig and its revision, so a file written against other pivots or limits is refused rather than silently bent.
A pose compiles to a mob clip frame, so a doll clip needs no new reader and a player clip plays on the doll.

**mobgen's maths, not a twin.** The doll poses with mobgen's own joint and transform maths, `core/joints.ts` and
`core/pose.ts`, so a doll pose and a mob clip cannot drift apart. The showcase ships them, with the `math.ts` they
import, as copies with their types stripped, as it ships the motion package (`site/tools.mjs`, `TYPESCRIPT_FILES`). A
forearm's twist that rolls the hand (`pronates`) is mobgen's too: no mob asks for it yet, and a humanoid given the
doll's frames would. The doll still frames its joints itself (`site/kinematics.mjs`, `frameAbout`): mobgen's vector
maths rounds a frame differently in its last digit, and a rig file ships its frames unrounded.

**Our own IK.** Limbs reach by analytic two-bone IK with a pole: it keeps elbows and knees hinges, applies limits in
one pass and reports the distance left when a limit holds, so an author sees what the rig refused. The pole is read
in the rest axes of the bone the chain hangs from, so a pole written for the standing doll still bends the elbow
the same way relative to a turned torso. A pose stands on the ground before it reaches, so a target is read off the
standing figure as the page shows it. three.js's `CCDIKSolver` was not taken: it poses a skinned mesh and keeps its
own per-axis Euler limits, a second limit convention on one rig.

**Clearance as a probe, not a pinned count.** A garment rides its doll parts rigidly, so what a pose changes is at
the joints. The posing page and the pose sheet probe where a pose shows the body through its garment, so a test can
assert the kind of finding instead of a count that moves with every garment; how findings are told apart is in
`docs/decisions/0011-clearance-classified.md`.

## Fingers and grips

Fingers are more bones under the hand in the same content (`models/dolls/player/rig.libsonnet`, `fingerBones`), one per
phalanx. The thumb is three bones in the fingers' frame (`thumbBones`) rather than a digit of its own kind: a
metacarpal that swings, rolls and lifts, then two phalanges that only bend. Opposition is the roll of that root,
read in the joint's own order with its swing and lift, because one three-freedom joint at the root is what lets the
same thumb wrap over a handle and meet a fingertip, while a fixed "opposition axis" does one of the two. A pose file
curls and spreads a hand by shorthand (`site/fingers.mjs`, `handAngles`), and names whole hands by preset
(`models/poses/hands.libsonnet`), so a clip's author never names twenty bones for a fist and every fist is the same
fist until a preset changes.

A grip is planned palm first, then fingers (`site/fingers.mjs`, `holdItem` then `closeHand`): the item carries a
grip socket, where the palm's face meets it and which way the thumb runs, the arm's two-bone solve puts the wrist
there, and each finger then flexes joint by joint from the knuckle out until the part it moves touches the item. The
fingers close by contact, not toward fingertip targets, because a target is a point the author guesses on the
item's surface, and a chain of three short phalanges under joint limits rarely reaches it exactly (fingertip CCD on
the same hand leaves the tips millimetres off a handle and runs into limits every step), while contact wraps any
handle the hand can span, with no per-item tuning beyond the socket.

A pinch is the exception (`site/fingers.mjs`, `pinchItem`): a hold names digits and the points on the item their pads
must reach, CCD bends those digits there, and the rest close by contact. A thin tab such as a charging handle's latch
is held between two pads, a contact closing finds no such pair, and the author knows the two faces the pads belong
on. The pose report gives each pinching digit's miss rather than the limits it met, since CCD presses against limits on
its way to a point it still reaches.

A power grip seats a handle across the palm short of the knuckle crease (the hand bone's `grip` share), where the
fingers wrap right round it into a fist; seated at the knuckle crease, the fingers only hook it and the palm stands
beside it like a paddle. The thumb closes last and as a finger does, joint by joint until contact, on the item and on
the closed fingers, so it comes to rest over the fist. That works because its joints bend it in the plane of the palm,
across toward the fingers, as a thumb's do: with its hinge the fingers' own, bending toward the palm's face, a lifted
thumb curled away from the fist and stood in the air, and a search over all its joint angles for a seat on the item
could only lay it along the handle beside the fist, its knuckle standing off the palm. The grip preset lifts the thumb
so that its knuckle stands before the fist, and contact does the rest. The
knuckle row slants back toward the little finger, as the metacarpal heads arc, so the fist steps down from index to
little; a palm split in two would arch the same way only with another bone and part for every hand, glove and mob to
carry. The handle crosses the palm slanted
(the hand bone's `gripSlant`), from the index finger's root to the heel under the little finger, as a hand takes a
shaft: held square like a bar, each finger must reach a different way round it and the little finger, whose knuckle
sits furthest back, stands off the fist. The slant lives on the hand and a hold may give its own, so a held item
placed in the world keeps its line and the wrist takes up the turn. A hold that
is no power grip, such as a hand cradling a handguard or pinching a latch, names its own seat on the palm. A melee
hand is the other exception: a game plays its clip on a figure whose rigid fist holds an item's grip point on the
palm's face at the arm's grip anchor, so the doll seats the handle's axis there (the hand layout's `fistShare`), the
handle sunk into its palm, rather than its surface at the power grip, which lies further from the wrist and would leave the weapon two
centimetres off the game's fist. The fingers
close first and the thumb last, so it closes over the haft's far side onto the curled fingers. The thumb starts lifted
off the palm and its root comes down onto the item from beyond, since lifting it from the palm side would drive it
through the haft it should wrap. The grip preset swings it across the palm and rolls it partly into opposition; swung
wide instead, it lies along the haft and leaves the hand open round it. A joint the preset sinks into the item opens
until its parts rest on it, or opens fully and leaves the joints beyond it to free theirs. A supporting hand under a
handguard has its own preset, the thumb swung in and barely rolled, so it lies along the handguard as a shooter's does
instead of standing off it. Each joint's swing is checked in steps rather than at its end alone, so no part passes through a thin item to
rest beyond, and each part is probed over a lattice on its faces, so an item's edge cannot pass between the probes.

The wrist flexes about the knuckle row, as the fingers do, and deviates about the palm's normal. Its limits are a
wrist's: far more flexion and extension than deviation. Bent about the arm's flex axis instead, the hand would swing in
the palm's plane, so the wide range would go to deviation, and a held item would leave the wrist's real bend to a
contorted elbow and shoulder. A hold's elbow pole points down and out, as a person's elbow does; where a hold asks
past a limit, the limit widens only within a person's range and only as far as a hold has shown it needs, and the rest
is the socket's or the pole's to fix.

## Key frames for placed items

A pose file states a held item's place in world terms, and where a rifle sits depends on the posed figure: its butt
pad in the shoulder pocket the stance moves, the eyes the head turns. A sequence such as the press check is therefore
written as key frames in the rifle's own terms (`models/poses/press-check.libsonnet`) and its pose files are generated
from them (`tools/press-check.mjs`), so a change to the doll's proportions or a frame is a rerun rather than eight
files of hand-carried coordinates, and a test compares the files with what the tool writes. The melee stances and
strikes are written the same way, a weapon class at a time (`models/poses/wields/`), and generated by one tool
(`tools/wields.mjs`), since what differs between classes is content, not code.

A strike is shipped as a clip, not only as key poses, so a game plays it without the solver. Its frames between keys
are blended in joint space and clamped to the doll's limits rather than solved per frame, because a solved in-between
can flip an elbow between neighbouring frames; only the hands that share the weapon are solved again, to keep their
grip. The clip names when each phase ends and when it hits within its span, so a game scales it to its own cooldown and still
decides hits in its simulation.

Each key frame carries its own timing beside its pose, because a check is not evenly paced: its moves differ in
length and the look into the port is a pause, so even spacing reads as mechanical. The timing is content, tuned
without code. The pose page's Seconds scales it rather than replacing it, so a reviewer can slow the check down and
keep its rhythm. Moves ease from rest to rest, as a practised hand's do, rather than starting and stopping at speed.

## Out of scope

- **A solver shared with mobgen**, with the doll's frames and limits given to mobgen's humanoid, waits for a humanoid
  mob that needs limits or a mob that needs IK (#133); until then the doll's IK stays its own, over the joint maths it
  already shares.
