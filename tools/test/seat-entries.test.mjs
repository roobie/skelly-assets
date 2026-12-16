import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

// What a seat's occupant gets in by, kept here and nowhere in the models, so that a vehicle whose opt-in flag is
// forgotten fails this list instead of shipping a seat no one can reach. A vehicle that gains or loses a seat entrance
// changes this list in the same commit.

const sides = (/** @type {string} */ name) => [`${name}_near`, `${name}_far`];
const FRONT = sides('front_door');
const REAR = sides('rear_door');
const CAB = sides('door');
const CREW = sides('crew_door');
const FOUR_DOOR = [...FRONT, ...REAR];
const VAN_SEATS = [...FOUR_DOOR, 'side_door'];
/** The panels of the doorways `doorways` of a bus whose leaves are `leaves`, each a jamb panel and a free one. */
const busDoors = (/** @type {string[]} */ leaves, /** @type {number[]} */ doorways) =>
  leaves.flatMap((leaf) => doorways.flatMap((d) => [`${leaf}_jamb_${d}`, `${leaf}_free_${d}`]));
const PAIRED = ['door_fwd', 'door_aft'];
const CITY_BUS = busDoors(PAIRED, [0, 1]);
const DOUBLE_DECKER = busDoors(PAIRED, [0]);

/** The closure sites each vehicle's openings must be bound to, variants included. @type {Record<string, string[]>} */
const ENTERED = {
  // Cars and vans.
  city_car: FRONT,
  electric_city_car: FRONT,
  microcar: FRONT,
  electric_microcar: FRONT,
  coupe: FRONT,
  convertible: FRONT,
  sports_car: FRONT,
  muscle_car: FRONT,
  classic_4x4: FRONT,
  hearse: FRONT,
  high_roof_van: FRONT,
  minivan: FRONT,
  panel_van: FRONT,
  electric_panel_van: FRONT,
  step_van: FRONT,
  cube_van: FRONT,
  refrigerated_van: FRONT,
  security_van: FRONT,
  food_truck: FRONT,
  ice_cream_van: FRONT,
  animal_control_van: FRONT,
  saloon: FOUR_DOOR,
  hybrid_saloon: FOUR_DOOR,
  electric_saloon: FOUR_DOOR,
  luxury_saloon: FOUR_DOOR,
  limousine: FOUR_DOOR,
  taxi: FOUR_DOOR,
  police_car: FOUR_DOOR,
  estate: FOUR_DOOR,
  suv: FOUR_DOOR,
  hybrid_suv: FOUR_DOOR,
  electric_crossover: FOUR_DOOR,
  crew_pickup: FOUR_DOOR,
  ambulance: [...FRONT, ...REAR, 'side_door'],
  hybrid_ambulance: [...FRONT, ...REAR, 'side_door'],
  minibus: VAN_SEATS,
  electric_minibus: VAN_SEATS,
  riot_van: VAN_SEATS,
  camper_van: VAN_SEATS,
  prisoner_van: VAN_SEATS,
  // Buses: every panel of a doorway's leaves shuts it.
  school_bus: [...busDoors(['door'], [0]), 'rear_door'],
  prison_bus: busDoors(['door'], [0]),
  city_bus: CITY_BUS,
  electric_city_bus: CITY_BUS,
  double_decker: DOUBLE_DECKER,
  hybrid_double_decker: DOUBLE_DECKER,
  tour_bus_open_top: DOUBLE_DECKER,
  articulated_bus: [...CITY_BUS, ...busDoors(['aft_door_fwd', 'aft_door_aft'], [0])],
  // Trucks and machines.
  box_truck: CAB,
  conventional_box_truck: CAB,
  electric_box_truck: CAB,
  bucket_truck: CAB,
  car_transporter: CAB,
  cement_mixer: CAB,
  flatbed_truck: CAB,
  hybrid_refuse_truck: CAB,
  refuse_truck: CAB,
  light_4x4_truck: CAB,
  military_cargo_truck: CAB,
  mobile_crane: CAB,
  semi_tractor: CAB,
  street_sweeper: CAB,
  tanker_truck: CAB,
  tipper_truck: CAB,
  tow_truck: CAB,
  technical: CAB,
  classic_small_car: CAB,
  military_ambulance: [...CAB, ...REAR],
  airport_crash_tender: [...CAB, ...CREW],
  fire_engine: [...CAB, ...CREW],
  rescue_truck: [...CAB, ...CREW],
  swat_truck: [...CAB, ...REAR],
  bulldozer: sides('cab_door'),
  tractor: sides('cab_door'),
  excavator: ['cab_door'],
  combine_harvester: ['cab_door'],
  skid_steer: ['door'],
  // Military.
  half_track: [...sides('cab_door'), 'rear_door'],
  light_tactical_vehicle: FOUR_DOOR,
  utility_4x4: FOUR_DOOR,
  cab_over_field_car: [...sides('cab_door'), ...sides('side_door'), 'rear_door'],
  cv9040: ['driver_hatch', 'troop_hatch', 'rear_door'],
  apc: ['driver_hatch', ...sides('squad_hatch'), 'ramp'],
  apc_scifi_wheeled: ['ramp', 'side_door', ...sides('hatch')],
  // Aircraft: only a strip of the doorway fits an upright volume.
  light_helicopter: CAB,
  news_helicopter: [...FRONT, ...REAR],
  police_helicopter: [...FRONT, ...REAR],
  military_transport_helicopter: [...sides('cabin_door'), ...sides('cockpit_door')],
  short_military_transport_helicopter: sides('cabin_door'),
  air_ambulance: [...FRONT, ...sides('sliding_door')],
  heavy_cargo_helicopter: sides('crew_door'),
};
// The crew hatches a turret's lids shut, by the vehicle that carries the turret.
Object.assign(ENTERED, {
  apc: [...(ENTERED['apc'] ?? []), 'turret_hatch'],
  cv9040: [...(ENTERED['cv9040'] ?? []), 'commander_hatch', 'gunner_hatch'],
});

/**
 * Closure sites a seat is reached through that stay undeclared on purpose, with the reason. Each one still exists as a
 * site of its vehicle, so a stale entry fails, and none may be bound, so a declared one is moved to `ENTERED`.
 * @type {Record<string, Record<string, string>>}
 */
const OPEN = {
  minivan: Object.fromEntries(REAR.map((id) => [id, 'its slide is not modelled'])),
  // Each half stops short of the centreline, so the shut pair leaves a seam down the cutout; closing it would change the
  // drawing, so the owner chooses. A stretcher, not a seat, is loaded through it.
  air_ambulance: Object.fromEntries(
    sides('clamshell_door').map((id) => [id, 'the shut halves leave a seam down the middle of the cutout']),
  ),
  // No seat is aft of the cockpit, so nothing is entered through the ramp.
  heavy_cargo_helicopter: { ramp: 'no seat is reached through the ramp' },
  // Each lid stands off the baked plate, so the shut closure leaves a gap in the cutout; moving a lid would change the
  // drawing, so the owner chooses between waiting and a contract change.
  main_battle_tank: Object.fromEntries(
    ['driver_hatch', 'commander_hatch', 'loader_hatch'].map((id) => [id, 'the lid does not cover the baked cutout']),
  ),
  // The ring part of the cupola collides as one whole box, which fills the volume.
  apc: { cupola_lid: 'the cupola ring collides as a whole box, which fills the volume' },
  // The drawing leaves each doorway open where a closure should shut it; the specs say how.
  shuttle_bus: Object.fromEntries(
    busDoors(PAIRED, [0, 1]).map((id) => [id, 'the seam seal lies behind the wall, leaving a slit through it']),
  ),
  coach: {
    door_arm_0: 'the open arms cross the doorway',
    door_leaf_0: 'the shut leaf stops short of the free end',
  },
};

/**
 * The openings left open by design, as `owner/port` for each vehicle: a port bound to null. A side that becomes open,
 * or one that closes, changes this list.
 * @type {Record<string, string[]>}
 */
const OPEN_PORTS = {
  // The open tub's cut-out has no closure.
  army_jeep: ['tub/entry_far', 'tub/entry_near'],
};

/** @typedef {{ id: string; openings?: Record<string, string[] | null> }} Site */
/** @type {Record<string, { sites?: Site[] }>} */
const placements = JSON.parse(evaluateJsonnet("import 'models/vehicles/placements.libsonnet'"));
const bindings = (/** @type {string} */ vehicle) =>
  (placements[vehicle]?.sites ?? []).flatMap((site) =>
    Object.entries(site.openings ?? {}).map(([port, closure]) => ({ owner: site.id, port, closure })),
  );
const bound = (/** @type {string} */ vehicle) => bindings(vehicle).flatMap(({ closure }) => closure ?? []);
const openPorts = (/** @type {string} */ vehicle) =>
  bindings(vehicle)
    .filter(({ closure }) => closure === null)
    .map(({ owner, port }) => `${owner}/${port}`)
    .sort();

test('every vehicle a seat is entered through declares an opening bound to each of its entrances', () => {
  for (const [vehicle, entrances] of Object.entries(ENTERED)) {
    assert.ok(placements[vehicle], `${vehicle} is a vehicle`);
    const ids = new Set((placements[vehicle]?.sites ?? []).map(({ id }) => id));
    for (const entrance of entrances) {
      assert.ok(ids.has(entrance), `${vehicle} has a ${entrance} site`);
      assert.ok(bound(vehicle).includes(entrance), `${vehicle} binds an opening to ${entrance}`);
    }
  }
});

test('no vehicle binds an opening to a closure its seat inventory does not list', () => {
  for (const vehicle of Object.keys(placements)) {
    const extra = bound(vehicle).filter((id) => !(ENTERED[vehicle] ?? []).includes(id));
    assert.deepEqual(extra, [], `${vehicle} binds closures the inventory does not list`);
  }
});

test('an entrance left undeclared on purpose is still a closure of its vehicle and binds no opening', () => {
  for (const [vehicle, closures] of Object.entries(OPEN)) {
    const ids = new Set((placements[vehicle]?.sites ?? []).map(({ id }) => id));
    for (const closure of Object.keys(closures)) {
      assert.ok(ids.has(closure), `${vehicle} still has a ${closure} site`);
      assert.ok(!bound(vehicle).includes(closure), `${vehicle} declares ${closure}: move it to the entered list`);
    }
  }
});

test('the sides left open by design are the listed owner and port pairs, and no others', () => {
  for (const vehicle of Object.keys(placements)) {
    assert.deepEqual(openPorts(vehicle), [...(OPEN_PORTS[vehicle] ?? [])].sort(), `${vehicle}'s open ports`);
  }
});
