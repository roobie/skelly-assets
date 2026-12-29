local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local opening = import 'opening.libsonnet';
local filler = import 'filler.libsonnet';
local s = import 'apc.spec.libsonnet';
local turret = import 'turret-kit.libsonnet';
local prisms = import 'prism-kit.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
// A prism along x has the (y, z) profile.
local paint = { paint: s.paint };
// The fuel cap on the tank's rear face, between its straps.
local fuelCap = filler.disc('filler', [-0.24, 0.39, 0], [-1, 0, 0], 3 * k.grain, 'steel', 'steel');
local axle(id, massKg, finish) = k.compound(id, massKg, [
  box('beam', 'steel', [-0.06, -0.06, -1.02], [0.06, 0.06, 1.02]),
  box('diff', 'steel', [-0.2, -0.16, -0.2], [0.2, 0.08, 0.2]),
] + bothSides([
  box('link', 'steel', [-0.05, 0.06, 0.68], [0.05, 0.28, 0.8]),
  k.turned('hub', 'hub', 'z', k.disc(0.15, 0.9, 1.02)),
]), { steel: 'steel-parkerized', hub: 'steel-grey' } + finish);
local louvre(i) = box('louvre_' + i, 'grille', [1.22 + i * 0.16, 2.44, 0.12], [1.32 + i * 0.16, 2.46, 1.08]);
// Each opening part turns about its outer corner on the hinge side, so it swings out of the hull's way at every angle.
local rampPins = k.hingePins('ramp_pin', 'z', [s.rear - 0.22, 0.81, -s.rampPinZ], [s.rear - 0.22, 0.81, s.rampPinZ], 'steel');
local hatch = k.hatch(s.hatch.radius, s.hatch.thickness, s.hatch.open);
local driverHatch = k.hatch(s.driverHatch.radius, s.driverHatch.thickness, s.driverHatch.open);
// The roof is open under the hatches and inside the turret ring, so the open turret hatch looks down into the hull.
// The cupola's ring is open as far as its hole, so its lid opens onto the hull below too.
local driverHole = k.hatchHole(s.driverX, s.driverZ, s.driverHatch.radius);
local cupolaHole = k.hatchHole(s.cupola.x, s.cupola.z, s.hatch.radius);
// Each periscope hangs from a sealed insert in the roof; the far bench's is the near one's mirror.
local scopes = s.periscopes;
local benchScopes = [[scopes.bench[0], side * scopes.bench[1]] for side in [1, -1]];
local roofHoles = [driverHole, k.ringHole(s.turretX, s.ring.inner), cupolaHole]
                  + [k.hatchHole(s.squadHatch.x, z, s.hatch.radius) for z in [s.squadHatch.z, -s.squadHatch.z]]
                  + [prisms.hole(p[0], p[1]) for p in scopes.driver]
                  + [prisms.beamHole(p[0], p[1]) for p in benchScopes];
local inserts = [
  prisms.relay('prism_relay_' + i, scopes.driver[i][0], scopes.driver[i][1], [s.roof, s.roofTop])
  for i in std.range(0, std.length(scopes.driver) - 1)
] + [
  prisms.beamRelay('bench_relay_' + i, benchScopes[i][0], benchScopes[i][1], [s.roof, s.roofTop])
  for i in std.range(0, std.length(benchScopes) - 1)
];
// The driver climbs out forward, away from the turret.
local driverOpening = opening.hatch('driver_hatch', driverHole, s.roofTop, s.roof, [1, 0, 0], k.grain);
// The squad climbs out to the side.
local squadHole(side) = k.hatchHole(s.squadHatch.x, side * s.squadHatch.z, s.hatch.radius);
local squadOpenings = [opening.hatch('squad_hatch_' + name[0], squadHole(name[1]), s.roofTop, s.roof, [0, 0, name[1]], k.grain) for name in [['near', 1], ['far', -1]]];
// The ramp's door fills the rear frame, between its posts and from its sill to its header.
local rampOpening = opening.endDoor('ramp', { z: [-0.62, 0.62], y: [0.81, 2.19], inner: s.rear, outer: s.rear - 0.14 }, k.grain);
frame.vehicleRows({ tags: { 'vehicle-body': ['armoured'] } }, prisms.rows('apc_driver', 'APC driver', s.roofTop - s.roof, scopes.stem, scopes.rise) + [
  prisms.beamRow('apc_bench', 'APC bench', s.roofTop - s.roof),
  k.compound('apc_hull_belly', 1660, [
    k.xPrism('v_hull', 'paint', [[s.belly, -0.55], [0.8, -s.wall], [s.floor, -s.wall], [s.floor, s.wall], [0.8, s.wall], [s.belly, 0.55]], [s.rear, 2.81]),
    box('deck', 'floor', [s.rear, s.floor, -0.88], [2.81, s.floor + 0.02, 0.88]),
  ] + bothSides([
    box('lower_wall', 'paint', [s.rear, s.floor, 0.88], [2.81, s.shelf, s.wall]),
  ]), paint + { floor: 'steel-grey' }) + { title: 'APC hull belly' },
  k.compound('apc_hull_side', 640, [
    box('shelf', 'paint', [s.rear, s.shelf, 0.88], [2.5, s.shelf + 0.06, s.side]),
    k.xPrism('wall', 'paint', [[s.shelf, 1.25], [s.roof, 1.18], [s.roof, s.sideTop], [s.shelf, s.side]], [s.rear, 2.5]),
    prism('cheek', 'paint', [[2.5, 1.19], [3.2, 1.19], [3.2, 1.77], [2.56, s.roofTop], [2.5, s.roofTop]], [1.25, s.side]),
  ], paint) + { title: 'APC hull side' },
  k.compound('apc_hull_nose', 750, [
    box('floor', 'paint', [2.81, s.belly, -1.25], [3.02, s.belly + 0.06, 1.25]),
    prism('lower_glacis', 'paint', [[3.0, s.belly], [s.nose, 0.97], [3.44, 1.0], [2.96, 0.66]], [-1.25, 1.25]),
    box('nose_plate', 'paint', [3.44, 0.97, -1.25], [s.nose, 1.47, 1.25]),
    prism('upper_glacis', 'paint', [[s.nose, 1.47], [2.56, s.roofTop], [2.5, 2.35], [3.44, 1.41]], [-1.25, 1.25]),
    box('tow_eye_bar', 'steel', [s.nose, 0.97, -0.75], [s.nose + 0.05, 1.03, 0.75]),
  ] + bothSides([
    prism('cheek', 'paint', [[2.81, s.belly], [3.0, s.belly], [s.nose, 0.97], [s.nose, 1.47], [2.56, s.roofTop], [2.5, s.roofTop], [2.5, 1.19]], [1.19, 1.25]),
    box('tow_eye', 'steel', [s.nose, 0.9, 0.62], [s.nose + 0.08, 1.1, 0.72]),
  ]), paint + { steel: 'steel-parkerized' }) + { title: 'APC hull nose' },
  k.compound('apc_hull_roof', 790,
             k.holed(box('plate', 'paint', [s.rear, s.roof, -s.sideTop], [2.56, s.roofTop, s.sideTop]), roofHoles) + inserts,
             paint + { steel: 'steel-parkerized' }) + { title: 'APC hull roof' } + opening.ports([driverOpening] + squadOpenings),
  k.compound('apc_hull_rear', 175, [
    box('sill', 'paint', [s.rear - 0.14, s.belly, -s.wall], [s.rear, 0.81, s.wall]),
    box('header', 'paint', [s.rear - 0.14, 2.19, -s.sideTop], [s.rear, s.roofTop, s.sideTop]),
  ] + bothSides([
    box('post', 'paint', [s.rear - 0.14, 0.81, 0.625], [s.rear, 2.19, 1.25]),
    box('bumper', 'steel', [s.rear - 0.19, 0.72, 0.65], [s.rear - 0.125, 0.81, 1.2]),
    // Under the ramp's pins, reaching out from the sill.
    box('ramp_bracket', 'steel', [s.rear - 0.22, 0.75, s.rampPinZ - 0.04], [s.rear - 0.14, 0.81, s.rampPinZ + 0.04]),
  ]), paint + { steel: 'steel-parkerized' }) + { title: 'APC hull rear' } + opening.ports([rampOpening]),
  k.compound('apc_ramp', 120, [
    box('plate', 'paint', [s.rear - 0.19, 0.81, -0.62], [s.rear - 0.125, 2.19, 0.62]),
    box('rib_low', 'paint', [s.rear - 0.23, 1.1, -0.5], [s.rear - 0.19, 1.16, 0.5]),
    box('rib_high', 'paint', [s.rear - 0.23, 1.75, -0.5], [s.rear - 0.19, 1.81, 0.5]),
    box('hinge_bar', 'steel', [s.rear - 0.22, 0.81, -0.6], [s.rear - 0.15, 0.87, 0.6]),
    box('handle', 'steel', [s.rear - 0.26, 1.42, -0.12], [s.rear - 0.19, 1.47, 0.12]),
  ] + rampPins, paint + { steel: 'steel-parkerized' }, motion=k.motion.hinge(rampPins, 'rear', s.rampOpen)) + { title: 'APC ramp' },
  // Hangs on a rear post beside the ramp, outside the troop cabin: the origin is on the post's rear face, +x into the hull.
  k.compound('apc_fuel_tank', 70, [
    box('tank', 'paint', [-0.24, 0, -0.26], [0, 0.78, 0.26]),
    box('strap_low', 'steel', [-0.26, 0.14, -0.27], [-0.24, 0.2, 0.27]),
    box('strap_high', 'steel', [-0.26, 0.58, -0.27], [-0.24, 0.64, 0.27]),
  ] + fuelCap.pieces, paint + { steel: 'steel-parkerized' }) + { title: 'APC fuel tank' } + opening.ports([fuelCap.port]),
  k.compound('apc_applique', 50, [
    box('plate', 'paint', [-0.54, 0, -0.08], [0.54, 0.72, 0.05]),
    box('rim_top', 'steel', [-0.5, 0.66, 0.05], [0.5, 0.7, 0.07]),
    box('rim_low', 'steel', [-0.5, 0.02, 0.05], [0.5, 0.06, 0.07]),
  ], paint + { steel: 'steel-parkerized' }) + { title: 'APC applique' },
  axle('apc_axle_steered', 390, {}) + { title: 'APC steered axle' },
  axle('apc_axle_driven', 370, {}) + { title: 'APC driven axle' },
  k.compound('apc_stowage_bin', 40, [
    box('bin', 'paint', [-0.31, 0.625, s.wall], [0.44, s.shelf, s.side]),
    box('lid_edge', 'steel', [-0.34, 1.12, s.side], [0.47, 1.16, s.side + 0.02]),
    box('hasp', 'steel', [0.04, 0.95, s.side], [0.1, 1.12, s.side + 0.03]),
  ], paint + { steel: 'steel-parkerized' }) + { title: 'APC stowage bin' },
  k.compound('apc_turret_ring', 150, [
    k.turned('ring', 'steel', 'y', k.annulus(s.ring.inner, s.ring.outer, 0, s.ring.height)) + { sides: 24 },
  ], { steel: 'steel-parkerized' }) + { title: 'APC turret ring' },
  // Its lid is an `apc_hatch` of its own, placed on the ring, so it opens as the roof hatches do.
  k.compound('apc_cupola', 20, [
    k.turned('ring', 'paint', 'y', k.annulus(cupolaHole.radius, s.cupola.radius, 0, s.cupola.height)) + { sides: 12 },
  ], paint) + { title: 'APC cupola' },
  k.compound('apc_hatch', 25, hatch.pieces, paint + { steel: 'steel-parkerized' }, motion=hatch.motion) + { title: 'APC hatch' },
  k.compound('apc_driver_hatch', s.driverHatch.massKg, driverHatch.pieces, paint + { steel: 'steel-parkerized' }, motion=driverHatch.motion)
  + { title: 'APC driver hatch' },
  k.compound('apc_engine_deck', 180, [
    box('frame', 'paint', [1.15, s.roofTop, 0.05], [2.48, 2.44, 1.15]),
    box('exhaust_cowl', 'paint', [0.86, s.roofTop, 0.8], [1.15, 2.53, 1.12]),
    k.turned('exhaust_outlet', 'pipe', 'y', k.disc(0.06, 2.53, 2.65), [1.0, 0, 0.96]) + { sides: 12 },
  ] + [louvre(i) for i in std.range(0, 6)], paint + { grille: 'plastic-black', pipe: 'steel-spall-black' }) + { title: 'APC engine deck' },
  k.compound('apc_bench', 45, [
    box('seat', 'cloth', [-2.65, 1.25, 0.52], [-0.25, 1.31, 0.88]),
    box('back', 'cloth', [-2.65, 1.31, 0.82], [-0.25, 1.85, 0.88]),
    box('leg_front', 'steel', [-0.35, s.floor, 0.56], [-0.27, 1.25, 0.62]),
    box('leg_rear', 'steel', [-2.62, s.floor, 0.56], [-2.54, 1.25, 0.62]),
  ], { cloth: 'cloth-seat', steel: 'steel-grey' }) + { title: 'APC bench' },
  k.compound('apc_wall_locker', 30, [
    box('locker', 'paint', [-0.2, 1.3, 0.8], [0.65, 2.2, 1.14]),
    box('door_line', 'steel', [0.2, 1.36, 0.78], [0.23, 2.14, 0.8]),
  ], paint + { steel: 'steel-grey' }) + { title: 'APC wall locker' },
  k.compound('apc_rifle_rack', 12, [
    box('lower_rail', 'steel', [-2.6, 2.0, 0.98], [-0.3, 2.04, 1.1]),
    box('upper_rail', 'steel', [-2.6, 2.2, 0.98], [-0.3, 2.24, 1.1]),
  ], { steel: 'steel-grey' }) + { title: 'APC rifle rack' },
  k.compound('apc_ammo_rack', 60, [
    // The rack stops under the far wall locker's floor.
    box('rack', 'steel', [0.0, s.floor, -0.86], [0.8, 1.3, -0.5]),
    box('door', 'paint', [0.05, 0.9, -0.5], [0.75, 1.25, -0.48]),
  ], paint + { steel: 'steel-grey' }) + { title: 'APC ammo rack' },
  k.compound('apc_driver_panel', 25, [
    box('panel', 'dash', [2.15, 1.3, -1.0], [2.3, 1.55, -0.2]),
    box('column', 'steel', [2.05, s.floor, -0.68], [2.15, 1.3, -0.52]),
  ], { dash: 'plastic-black', steel: 'steel-grey' }) + { title: 'APC driver panel' },
] + turret.classRows('one_man_mg') + turret.turretRows('apc_turret'))
