// The doll's locomotion, as tools/locomotion.mjs bakes it into the clips a game plays: how it stands and idles, its
// walks and the poses it lies or crouches in. Seeded from ahg3's figure gait (a port of arpg1's avatar gait), whose look
// the owner judged there. Angles are degrees in the rig's terms (models/dolls/player/rig.libsonnet): [flex, twist, abduct],
// flex positive the way the joint works most, written for each bone as the rig names it.
//
// `bones` names the bones each part of the gait turns: the legs, knees, feet, arms and elbows, left then right, and
// `lean`, the bones the body leans forward by, each taking what it can within its limits before the next: leaning from
// the hips first lets a walk's back swing keep within the hip's extension while its feet land where they would.
//
// `stand`: the elbows' bend standing still, and the idle's sway over it, oscillators as mobgen writes an idle's motion
// (tools/actorCompose.mjs, `applyMotion`), about the model frame's axes.
//
// `walks`: by name, a walk loop of `frames` poses. `swingDeg`: how far each thigh swings either side of upright;
// `bendDeg`: the knees' bend all through it (a crouch); `kneeDeg`: how much further a knee bends at mid-swing;
// `armShare`: the arms' swing as a share of the thighs'; `elbowDeg` the elbows' bend, and `elbowFollow` the share of
// an arm's forward swing it bends further by; `leanDeg`: the body's lean forward. `speedMetresPerSecond` is the pace the
// walk is drawn for, which a game may use to choose between walks and the posing page plays it at; the stride, and so
// the pace of the feet, comes from the swing and the legs.
//
// `poses`: by name, a pose held still: angles by bone over the rest pose, stood on the ground.
//
// `keyed`: by name, a clip moved through key poses, which a gait cannot draw: a finite one over `seconds`, or a `loop`
// once every `seconds`, baked at `framesPerSecond`. Each key is a pose's angles at `at`, its share of the span (a
// loop's first at 0, its last moving on to its first), with the `easing` of the move into it (site/clipFrames.mjs,
// `EASINGS`). A finite clip starts from a frame of another clip, `from`, and ends in one, `into`, each
// `{ clip, frame }` and taken as its first and last keys, so a game chains them without a pop; `into` names the easing
// of the move into it. A key stands on the ground, its feet level unless it turns them, unless it is `airborne`, as is
// a frame it takes from a clip in the air: off the ground the hips ride at one height over the point a game moves
// through the air, the highest that any key leaving or meeting the ground stands them, so a leg drawn up lifts its foot
// clear rather than dropping the body. A clip that `mirrors` another is its keys with left and right swapped, between
// its own `from` and `into`, so the two sides cannot drift apart. The arms swing no faster than 600°/s, past which a
// swing reads as a snap.
local frames = 32;
// Both feet up on the toes with the legs straight: the instant a landing meets the ground, as a figure lands on the
// balls of its feet, and with the knees a little bent still, the instant a jump leaves it. The toes are nearly as
// pointed as in the air, so a leg drawn up from here or reaching down to it touches the ground only here, and the legs
// lean forward so the toes stand where the stand's do, rather than sliding over the ground as the heels come down.
local onToes = {
  pelvis: [6, 0, 0],
  'thigh.L': [15, 0, 0],
  'shin.L': [8, 0, 0],
  'foot.L': [30, 0, 0],
  'ball.L': [-8, 0, 0],
  'thigh.R': [15, 0, 0],
  'shin.R': [8, 0, 0],
  'foot.R': [30, 0, 0],
  'ball.R': [-8, 0, 0],
};
// In the air, rising or falling: the legs drawn up, one further than the other so the figure does not read as stood on
// nothing, the toes pointed, and the arms raised forward and out for balance.
local air = {
  pelvis: [5, 0, 0],
  'thigh.L': [45, 0, 4],
  'shin.L': [75, 0, 0],
  'foot.L': [20, 0, 0],
  'thigh.R': [25, 0, -4],
  'shin.R': [45, 0, 0],
  'foot.R': [15, 0, 0],
  'upperArm.L': [40, 0, 55],
  'forearm.L': [25, 0, 0],
  'upperArm.R': [40, 0, -55],
  'forearm.R': [25, 0, 0],
};
{
  framesPerSecond: 30,
  bones: {
    legs: ['thigh.L', 'thigh.R'],
    knees: ['shin.L', 'shin.R'],
    feet: ['foot.L', 'foot.R'],
    arms: ['upperArm.L', 'upperArm.R'],
    elbows: ['forearm.L', 'forearm.R'],
    lean: ['pelvis', 'spine'],
  },
  stand: {
    elbowDeg: 10,
    motion: [
      { periodSimSeconds: 4, amplitudeDeg: 1, salt: 1, bones: [{ bone: 'spine', axis: 'x', scale: -1 }] },
      {
        periodSimSeconds: 6,
        amplitudeDeg: 1,
        salt: 2,
        bones: [{ bone: 'spine', axis: 'z', scale: 0.6 }, { bone: 'neck', axis: 'z', scale: 0.4 }],
      },
      { periodSimSeconds: 7, amplitudeDeg: 5, salt: 3, bones: [{ bone: 'head', axis: 'y', scale: 1 }] },
    ],
  },
  walks: {
    // Low and wary: knees soft all through, a forward lean, the arms held in close.
    sneak: { frames: frames, speedMetresPerSecond: 1.0, swingDeg: 15, bendDeg: 15, kneeDeg: 45, armShare: 0.4, elbowDeg: 35, elbowFollow: 0.5, leanDeg: 10 },
    walk: { frames: frames, speedMetresPerSecond: 1.5, swingDeg: 20, bendDeg: 0, kneeDeg: 40, armShare: 0.8, elbowDeg: 10, elbowFollow: 0.7, leanDeg: 2 },
    run: { frames: frames, speedMetresPerSecond: 4.0, swingDeg: 32, bendDeg: 0, kneeDeg: 80, armShare: 0.9, elbowDeg: 75, elbowFollow: 0.3, leanDeg: 12 },
    crouch_walk: { frames: frames, speedMetresPerSecond: 0.9, swingDeg: 16, bendDeg: 50, kneeDeg: 30, armShare: 0.4, elbowDeg: 40, elbowFollow: 0.5, leanDeg: 25 },
  },
  poses: {
    // Down on the right knee, the left foot planted ahead, the hands drawn up in front.
    crouch: {
      spine: [15, 0, 0],
      'upperArm.L': [30, 0, 0],
      'forearm.L': [70, 0, 0],
      'upperArm.R': [20, 0, 0],
      'forearm.R': [80, 0, 0],
      'thigh.L': [80, 0, 0],
      'shin.L': [80, 0, 0],
      'thigh.R': [-5, 0, 0],
      'shin.R': [85, 0, 0],
    },
    // Flat on the front, the arms reaching ahead and the head raised to look forward.
    prone: {
      pelvis: [90, 0, 0],
      neck: [-30, 0, 0],
      head: [-25, 0, 0],
      'upperArm.L': [150, 0, -15],
      'upperArm.R': [150, 0, 15],
      'forearm.L': [30, 0, 0],
      'forearm.R': [30, 0, 0],
      'thigh.L': [0, 0, 8],
      'thigh.R': [0, 0, -8],
    },
    // Down on the back, propped on one side, one knee drawn up and the head turned.
    downed: {
      pelvis: [-80, 0, 0],
      neck: [25, 0, 0],
      head: [10, 25, 0],
      'upperArm.L': [0, 0, 25],
      'upperArm.R': [40, 0, -10],
      'forearm.R': [90, 0, 0],
      'thigh.L': [45, 0, 0],
      'shin.L': [85, 0, 0],
    },
    // Flat on the back, limbs flung apart and the head lolled to one side.
    dead: {
      pelvis: [-90, 0, 0],
      neck: [0, 25, 0],
      head: [0, 45, 0],
      'upperArm.L': [0, 0, 65],
      'upperArm.R': [0, 0, -80],
      'thigh.L': [0, 0, 12],
      'thigh.R': [0, 0, -18],
    },
  },
  keyed: {
    // From the stand: a quick dip into a crouch with the arms drawn back, then a drive up onto the toes as the arms
    // swing forward, leaving the ground a third of the way in, as a jump a player asks for must not lag, and the arms
    // carrying their swing on up and out into the air. The dip and the drive each take two frames, so the knees turn
    // at the 600–900°/s of a real jump's rather than in a snap.
    jump: {
      seconds: 0.4,
      from: { clip: 'stand', frame: 0 },
      into: { clip: 'fall', frame: 0, easing: 'ease-out' },
      keys: [
        // Loaded: the hips back and down, the trunk over the knees, the head up to keep the eyes ahead. The knees go
        // forward as far as the hips go back, so the feet keep their place on the ground.
        {
          at: 2 / 12,
          angles: {
            pelvis: [25, 0, 0],
            spine: [8, 0, 0],
            neck: [-12, 0, 0],
            head: [-12, 0, 0],
            'thigh.L': [52, 0, 0],
            'shin.L': [58, 0, 0],
            'thigh.R': [52, 0, 0],
            'shin.R': [58, 0, 0],
            'upperArm.L': [-15, 0, 5],
            'forearm.L': [20, 0, 0],
            'upperArm.R': [-15, 0, -5],
            'forearm.R': [20, 0, 0],
          },
        },
        // Driving up, the heels lifting: the legs under half straightened, so the hips speed up into the push-off and
        // leave the ground at their fastest, as straightening legs lift the hips less for each degree they turn. The
        // ankles start their push here, so it spreads over the drive's two frames rather than snapping in one.
        {
          at: 3 / 12,
          angles: {
            pelvis: [10, 0, 0],
            spine: [5, 0, 0],
            neck: [-7, 0, 0],
            head: [-7, 0, 0],
            'thigh.L': [38, 0, 0],
            'shin.L': [48, 0, 0],
            'foot.L': [-2, 0, 0],
            'thigh.R': [38, 0, 0],
            'shin.R': [48, 0, 0],
            'foot.R': [-2, 0, 0],
            'upperArm.L': [-9, 0, 9],
            'forearm.L': [20, 0, 0],
            'upperArm.R': [-9, 0, -9],
            'forearm.R': [20, 0, 0],
          },
        },
        // Pushed off: on the toes, the knees a little bent still, the arms swinging forward through hanging.
        {
          at: 4 / 12,
          angles: onToes {
            'thigh.L': [20, 0, 0],
            'shin.L': [18, 0, 0],
            'foot.L': [28, 0, 0],
            'thigh.R': [20, 0, 0],
            'shin.R': [18, 0, 0],
            'foot.R': [28, 0, 0],
            'upperArm.L': [0, 0, 15],
            'forearm.L': [20, 0, 0],
            'upperArm.R': [0, 0, -15],
            'forearm.R': [20, 0, 0],
          },
        },
      ],
    },
    // In the air, rising or falling: the legs held still, so a landing may start anywhere in the loop, and the arms
    // and trunk breathing a little as a figure keeps its balance.
    fall: {
      seconds: 1.2,
      loop: true,
      keys: [
        { at: 0, easing: 'minimum-jerk', airborne: true, angles: air },
        {
          at: 0.5,
          easing: 'minimum-jerk',
          airborne: true,
          angles: air {
            spine: [3, 0, 0],
            'upperArm.L': [36, 0, 62],
            'forearm.L': [30, 0, 0],
            'upperArm.R': [36, 0, -62],
            'forearm.R': [30, 0, 0],
          },
        },
      ],
    },
    // From the air: the legs reaching down to meet the ground on the toes, then the knees and hips giving to take the
    // fall with the arms forward, and back up to the stand. It meets the ground a tenth of a second in.
    land: {
      seconds: 0.6,
      from: { clip: 'fall', frame: 0 },
      into: { clip: 'stand', frame: 0, easing: 'minimum-jerk' },
      keys: [
        {
          at: 3 / 18,
          angles: onToes {
            'upperArm.L': [35, 0, 45],
            'forearm.L': [30, 0, 0],
            'upperArm.R': [35, 0, -45],
            'forearm.R': [30, 0, 0],
          },
        },
        // Absorbed: the knees deep and the hips dropped, the trunk over them, the arms forward and the eyes ahead.
        {
          at: 8 / 18,
          easing: 'ease-out',
          angles: {
            pelvis: [22, 0, 0],
            spine: [10, 0, 0],
            neck: [-12, 0, 0],
            head: [-15, 0, 0],
            'thigh.L': [55, 0, 4],
            'shin.L': [70, 0, 0],
            'thigh.R': [53, 0, -4],
            'shin.R': [68, 0, 0],
            'upperArm.L': [30, 0, 25],
            'forearm.L': [35, 0, 0],
            'upperArm.R': [30, 0, -25],
            'forearm.R': [35, 0, 0],
          },
        },
      ],
    },
    // From the run just after its left foot plants ahead of the hips: the body carried over that straight leg as the
    // run carries it, then a drive up onto its toes as it runs on back, the right knee swung up, leaving the ground a
    // little over a tenth of a second in, into the air. On the ground the planted foot keeps the run's pace, so the
    // drive lifts the hips only as far as a straight leg rolling onto its toes does: the leap a run carries is forward.
    run_jump_left: {
      seconds: 0.4,
      from: { clip: 'run', frame: 2 },
      into: { clip: 'fall', frame: 0, easing: 'ease-out' },
      keys: [
        {
          at: 2 / 12,
          angles: {
            pelvis: [20, 0, 0],
            'thigh.L': [26, 0, 0],
            'thigh.R': [20, 0, 0],
            'shin.R': [75, 0, 0],
            'upperArm.L': [-8, 0, 5],
            'forearm.L': [72, 0, 0],
            'upperArm.R': [10, 0, -5],
            'forearm.R': [75, 0, 0],
          },
        },
        // The heel up as the hips pass over the foot, so the ankle's push spreads over the drive's last two frames.
        {
          at: 3 / 12,
          angles: {
            pelvis: [8, 0, 0],
            'thigh.L': [8, 0, 0],
            'foot.L': [15, 0, 0],
            'thigh.R': [35, 0, 0],
            'shin.R': [80, 0, 0],
            'upperArm.L': [-2, 0, 8],
            'forearm.L': [68, 0, 0],
            'upperArm.R': [5, 0, -8],
            'forearm.R': [72, 0, 0],
          },
        },
        {
          at: 4 / 12,
          angles: {
            pelvis: [12, 0, 0],
            'thigh.L': [12, 0, 0],
            'shin.L': [4, 0, 0],
            'foot.L': [42, 0, 0],
            'thigh.R': [50, 0, 0],
            'shin.R': [85, 0, 0],
            'upperArm.L': [5, 0, 10],
            'forearm.L': [65, 0, 0],
            'upperArm.R': [0, 0, -10],
            'forearm.R': [70, 0, 0],
          },
        },
      ],
    },
    // The same jump off the right foot, from where the run plants it as it plants the left at run_jump_left's start, so
    // a game waits at most half a stride for a foot to drive off rather than a whole one.
    run_jump_right: {
      mirrors: 'run_jump_left',
      from: { clip: 'run', frame: 2 + frames / 2 },
      into: { clip: 'fall', frame: 0, easing: 'ease-out' },
    },
    // From the air into the run: the left leg reaching forward to meet the ground a tenth of a second in, a little ahead
    // of the hips and near the height they flew at, the knee giving over the two frames after as the foot runs back
    // under the hips, into the run as it passes under them. On the ground the planted foot keeps near the run's pace,
    // and the hips keep falling from the air into the give rather than stopping at the ground. One landing serves:
    // when a figure lands is set by its flight, not its stride, and the run goes on from whichever frame it enters.
    run_land: {
      seconds: 5 / 30,
      from: { clip: 'fall', frame: 0 },
      into: { clip: 'run', frame: 12 },
      keys: [
        {
          at: 3 / 5,
          angles: {
            pelvis: [10, 0, 0],
            'thigh.L': [20, 0, 0],
            'shin.L': [0, 0, 0],
            'foot.L': [28, 0, 0],
            'ball.L': [-8, 0, 0],
            'thigh.R': [-10, 0, 0],
            'shin.R': [85, 0, 0],
            'upperArm.L': [10, 0, 25],
            'forearm.L': [55, 0, 0],
            'upperArm.R': [15, 0, -22],
            'forearm.R': [45, 0, 0],
          },
        },
        {
          at: 4 / 5,
          angles: {
            pelvis: [12, 0, 0],
            'thigh.L': [28, 0, 0],
            'shin.L': [31, 0, 0],
            'foot.L': [1, 0, 0],
            'thigh.R': [12, 0, 0],
            'shin.R': [80, 0, 0],
            'upperArm.L': [12, 0, 12],
            'forearm.L': [70, 0, 0],
            'upperArm.R': [-2, 0, -10],
            'forearm.R': [60, 0, 0],
          },
        },
      ],
    },
  },
}
