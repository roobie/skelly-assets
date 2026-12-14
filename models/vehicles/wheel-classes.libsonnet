// The brake classes of a wheel kit. Every wheel of one general size takes its default brake class, and a class that
// declares a `mount` interface is admitted to any wheel whose rim and load class match it (`wheel-kit.libsonnet`,
// `admits`), so a part salvaged from one vehicle fits another of the same class. A class offers a `disc` brake, a
// `drum` brake or both, since one size of wheel is braked either way on different vehicles; a vehicle chooses which,
// and a class leaves out a kind no wheel of its size is built for. A class is one entry here and holds only kind fields;
// `wheels.libsonnet` names each wheel's default class. Metres and kilograms; `wheel-kit.libsonnet` says each part's
// frame.
local k = import 'kit.libsonnet';
local g = k.grain;
local iron(fill) = { kgPerM3: 7200 * fill };
// Compact's rim brake face (30 mm) is not a grain multiple (31.25 mm) and exports as one voxel; it must match
// `rim.face` exactly. The axle-end datum lies two grains inboard of the wheel centre.
local compactFace = 0.030;
local compactMount = { datum: 'centre', face: compactFace, axle: -2 * g, wheelClasses: ['light'] };
local compactDrumWall = 0.021;
local compactDrumFace = 0.022;
{
  light: {
    disc: {
      // A vented disc: the friction ring round a top hat that bolts against the rim's face.
      disc: { id: 'brake_disc_light', title: 'Light brake disc', massKg: 5, radius: 0.14, hub: 0.085, thickness: 0.025, hat: 0.03, finish: { ring: 'iron-cast', hat: 'iron-dull' } },
      // A sliding caliper behind the hub, its pistons inboard of the disc: `inner` and `outer` are its reach from the
      // wheel's axis and `span` the degrees it wraps round the ring.
      caliper: { id: 'brake_caliper_light', title: 'Light brake caliper', massKg: 3, inner: 0.1, outer: 0.165, span: 60, housing: 0.035, jaw: 0.016, finish: 'paint-red' },
    },
    // A small car's rear drum. The drum's closed `face` bolts against the rim's face and its barrel runs `depth`
    // inboard, round shoes of `width` that a wheel cylinder, its `body` thick and `length` long, spreads across the
    // gap at the top, `gap` degrees wide; the backing plate closes the drum's open end and carries both.
    drum: {
      drum: { id: 'brake_drum_light', title: 'Light brake drum', massKg: 4.5, radius: 0.1, wall: 0.014, face: 0.012, depth: 0.055, finish: 'iron-cast' },
      backingPlate: { id: 'brake_backing_plate_light', title: 'Light brake backing plate', massKg: 1.5, thickness: 0.008, lip: 0.006, finish: 'paint-charcoal' },
      shoes: { id: 'brake_shoes_light', title: 'Light brake shoes', massKg: 1.4, thickness: 0.014, width: 0.035, gap: 30, finish: 'iron-dull' },
      wheelCylinder: { id: 'brake_wheel_cylinder_light', title: 'Light brake wheel cylinder', massKg: 0.3, body: 0.03, length: 0.075, finish: 'iron-cast' },
      shoeAssembly: { id: 'brake_shoe_assembly_light', title: 'Light brake shoe assembly' },
    },
  },
  // A 20-inch military or medium truck wheel's hydraulic drum. Its steel disc wheels are built only for drums, so the
  // class offers no disc.
  medium: {
    drum: {
      drum: { id: 'brake_drum_medium', title: 'Medium brake drum', massKg: 22, radius: 0.19, wall: 0.018, face: 0.016, depth: 0.09, finish: 'iron-cast' },
      backingPlate: { id: 'brake_backing_plate_medium', title: 'Medium brake backing plate', massKg: 4, thickness: 0.01, lip: 0.008, finish: 'paint-charcoal' },
      shoes: { id: 'brake_shoes_medium', title: 'Medium brake shoes', massKg: 7, thickness: 0.02, width: 0.065, gap: 26, finish: 'iron-dull' },
      wheelCylinder: { id: 'brake_wheel_cylinder_medium', title: 'Medium brake wheel cylinder', massKg: 0.7, body: 0.05, length: 0.13, finish: 'iron-cast' },
      shoeAssembly: { id: 'brake_shoe_assembly_medium', title: 'Medium brake shoe assembly' },
    },
  },
  heavy: {
    disc: {
      // A truck's air disc brake.
      disc: { id: 'brake_disc_heavy', title: 'Heavy brake disc', massKg: 34, radius: 0.215, hub: 0.12, thickness: 0.045, hat: 0.05, finish: { ring: 'iron-cast', hat: 'iron-dull' } },
      caliper: { id: 'brake_caliper_heavy', title: 'Heavy brake caliper', massKg: 22, inner: 0.15, outer: 0.25, span: 90, housing: 0.07, jaw: 0.032, finish: 'paint-charcoal' },
    },
    // A truck's 16.5 by 7 inch drum.
    drum: {
      drum: { id: 'brake_drum_heavy', title: 'Heavy brake drum', massKg: 45, radius: 0.21, wall: 0.022, face: 0.02, depth: 0.205, finish: 'iron-cast' },
      backingPlate: { id: 'brake_backing_plate_heavy', title: 'Heavy brake backing plate', massKg: 9, thickness: 0.012, lip: 0.01, finish: 'paint-charcoal' },
      shoes: { id: 'brake_shoes_heavy', title: 'Heavy brake shoes', massKg: 20, thickness: 0.03, width: 0.178, gap: 24, finish: 'iron-dull' },
      wheelCylinder: { id: 'brake_wheel_cylinder_heavy', title: 'Heavy brake wheel cylinder', massKg: 1.5, body: 0.07, length: 0.16, finish: 'iron-cast' },
      shoeAssembly: { id: 'brake_shoe_assembly_heavy', title: 'Heavy brake shoe assembly' },
    },
  },
  // A compact car's centre-datum brakes at the 31.25 mm vehicle grain, standalone (not derived from `light`) so edits
  // to `light` cannot move it.
  // Datum & orientation: wheel centre at [0, 0, 0], axle along z (+z outboard). The hat and drum face bolt to
  // `mount.face` (0.030 m); the hat's inboard end, disc ring inboard face and backing plate inboard face sit at
  // `mount.axle` (-2 * grain = -0.0625 m), so all parts share the wheel's voxel lattice. Loose caliper and backing-plate
  // rows keep the wheel centre as their origin, outside their own geometry (ADR 0005).
  // Fit assumptions: admitted to `light`-class wheels with `rim.face == 0.030` whose smooth and lattice bores clear the
  // drawn reach (16-inch rims take disc and drum; 15-inch rims take drum only because the caliper clashes with their
  // voxel barrel through a turn) and, for disc, whose hub disc holds the 70 mm hat.
  // Provenance: dimensions and material fill fractions are unsourced estimates for a compact European five-door
  // (vented cast-iron rotor 52% fill, hollow cast-iron hat 24% fill, cast-iron caliper with piston 45% fill, cast-iron
  // drum with 10 mm running wall, 8 mm web face and 65% boss, 2 mm pressed-steel backing plate over one grain, ribbed
  // cast-iron shoes 35% fill with 10%-fill steel return spring, and 55% cast-iron wheel cylinder).
  compact: {
    disc: {
      mount: compactMount,
      // Hat spans [mount.axle, mount.face] under the centre datum (`hat` is unused there); ring spans [mount.axle, -grain].
      disc: {
        id: 'brake_disc_compact',
        title: 'Compact brake disc',
        radius: 0.115,
        hub: 0.070,
        thickness: g,
        finish: { ring: 'iron-cast', hat: 'iron-dull' },
        weigh: { hat: iron(0.24), ring: iron(0.52) },
      },
      // The 24-sided rotor's corners stand at `radius / cos(pi / 24) ~= 0.11599 m`; a 2 mm radial margin
      // (`ringClearance: 0.002`) sets the bridge inner chord at ~0.11799 m (matching the trial's 0.118 m) so the bridge
      // clears the faceted rotor corners in both smooth and voxel exports while housing and jaw stay flush on the ring.
      caliper: {
        id: 'brake_caliper_compact',
        title: 'Compact brake caliper',
        inner: 0.093,
        outer: 0.145,
        span: 36,
        housing: g,
        jaw: 0.022,
        ringClearance: 0.002,
        finish: 'paint-red',
        weigh: { body: iron(0.45) },
      },
    },
    drum: {
      mount: compactMount,
      drum: {
        id: 'brake_drum_compact',
        title: 'Compact brake drum',
        radius: 0.100,
        wall: compactDrumWall,
        face: compactDrumFace,
        depth: compactFace + g,
        bossRadius: 0.024,
        finish: 'iron-cast',
        weigh: { drum: iron(0.010 / compactDrumWall) },
        weighByPiece: { face: iron(0.008 / compactDrumFace), boss: iron(0.65) },
      },
      backingPlate: {
        id: 'brake_backing_plate_compact',
        title: 'Compact brake backing plate',
        thickness: g,
        lip: 0.003,
        finish: 'paint-charcoal',
        weigh: { plate: { kgPerM3: 7850 * 0.002 / g } },
      },
      shoes: {
        id: 'brake_shoes_compact',
        title: 'Compact brake shoes',
        thickness: 0.034,
        width: g,
        gap: 30,
        // Return spring tie arc joining the two shoes beneath the hub; part of the shoes row for salvage parity.
        spring: { inner: 0.070, outer: 0.093, steps: 2, z: [0.008, 0.024], finish: 'paint-charcoal' },
        finish: 'iron-dull',
        weigh: { shoe: iron(0.35), tie: { kgPerM3: 7850 * 0.1 } },
      },
      wheelCylinder: {
        id: 'brake_wheel_cylinder_compact',
        title: 'Compact brake wheel cylinder',
        body: 0.024,
        length: 0.06,
        finish: 'iron-cast',
        weigh: { cylinder: iron(0.55) },
      },
      shoeAssembly: { id: 'brake_shoe_assembly_compact', title: 'Compact brake shoe assembly' },
    },
  },
}
