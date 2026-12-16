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

/** The closure sites each vehicle's openings must be bound to, variants included. @type {Record<string, string[]>} */
const ENTERED = {
  // Cars and vans.
  city_car: FRONT, electric_city_car: FRONT, microcar: FRONT, electric_microcar: FRONT, coupe: FRONT, convertible: FRONT,
  sports_car: FRONT, muscle_car: FRONT, classic_4x4: FRONT, hearse: FRONT, high_roof_van: FRONT, minivan: FRONT,
  panel_van: FRONT, electric_panel_van: FRONT, step_van: FRONT, cube_van: FRONT, refrigerated_van: FRONT,
  security_van: FRONT, food_truck: FRONT, ice_cream_van: FRONT, animal_control_van: FRONT,
  saloon: FOUR_DOOR, hybrid_saloon: FOUR_DOOR, electric_saloon: FOUR_DOOR, luxury_saloon: FOUR_DOOR,
  limousine: FOUR_DOOR, taxi: FOUR_DOOR, police_car: FOUR_DOOR, estate: FOUR_DOOR, suv: FOUR_DOOR,
  hybrid_suv: FOUR_DOOR, electric_crossover: FOUR_DOOR, crew_pickup: FOUR_DOOR,
  ambulance: [...FRONT, ...REAR, 'side_door'], hybrid_ambulance: [...FRONT, ...REAR, 'side_door'],
  minibus: VAN_SEATS, electric_minibus: VAN_SEATS, riot_van: VAN_SEATS, camper_van: VAN_SEATS,
  prisoner_van: VAN_SEATS, school_bus: ['rear_door'],
  // Trucks and machines.
  box_truck: CAB, conventional_box_truck: CAB, electric_box_truck: CAB, bucket_truck: CAB, car_transporter: CAB,
  cement_mixer: CAB, flatbed_truck: CAB, hybrid_refuse_truck: CAB, refuse_truck: CAB, light_4x4_truck: CAB,
  military_cargo_truck: CAB, mobile_crane: CAB, semi_tractor: CAB, street_sweeper: CAB, tanker_truck: CAB,
  tipper_truck: CAB, tow_truck: CAB, technical: CAB, classic_small_car: CAB, military_ambulance: [...CAB, ...REAR],
  airport_crash_tender: [...CAB, ...CREW], fire_engine: [...CAB, ...CREW], rescue_truck: [...CAB, ...CREW],
  swat_truck: [...CAB, ...REAR],
  bulldozer: sides('cab_door'), tractor: sides('cab_door'), excavator: ['cab_door'], combine_harvester: ['cab_door'],
  skid_steer: ['door'],
  // Military.
  half_track: [...sides('cab_door'), 'rear_door'],
  light_tactical_vehicle: FOUR_DOOR, utility_4x4: FOUR_DOOR,
  cab_over_field_car: [...sides('cab_door'), ...sides('side_door'), 'rear_door'],
  cv9040: ['driver_hatch', 'troop_hatch', 'rear_door'],
  main_battle_tank: ['driver_hatch'],
  apc: ['driver_hatch', ...sides('squad_hatch'), 'ramp'],
  apc_scifi_wheeled: ['ramp', 'side_door', ...sides('hatch')],
  // Aircraft: only a strip of the doorway fits an upright volume.
  light_helicopter: CAB,
  news_helicopter: [...FRONT, ...REAR], police_helicopter: [...FRONT, ...REAR],
  military_transport_helicopter: [...sides('cabin_door'), ...sides('cockpit_door')],
  short_military_transport_helicopter: sides('cabin_door'),
};

/**
 * Closure sites a seat is reached through that stay undeclared on purpose, with the reason. Each one still exists as a
 * site of its vehicle, so a stale entry fails, and none may be bound, so a declared one is moved to `ENTERED`.
 * @type {Record<string, Record<string, string>>}
 */
const OPEN = {
  minivan: { rear_door_near: 'its slide is not modelled', rear_door_far: 'its slide is not modelled' },
  air_ambulance: {
    front_door_near: 'aircraft door needs a sloped volume',
    sliding_door_near: 'aircraft door needs a sloped volume',
    clamshell_door_near: 'aircraft door needs a sloped volume',
  },
  heavy_cargo_helicopter: {
    ramp: 'aircraft door needs a sloped volume',
    crew_door_near: 'aircraft door needs a sloped volume',
  },
  school_bus: { door_jamb_0: 'fold doors wait for panels that move as one' },
  city_bus: { door_fwd_jamb_0: 'fold doors wait for panels that move as one' },
  double_decker: { door_fwd_jamb_0: 'fold doors wait for panels that move as one' },
  articulated_bus: { door_fwd_jamb_0: 'fold doors wait for panels that move as one' },
  prison_bus: { door_jamb_0: 'fold doors wait for panels that move as one' },
  coach: { door_leaf_0: 'pivot doors wait for panels that move as one' },
};

/** @typedef {{ id: string; openings?: Record<string, string | null> }} Site */
/** @type {Record<string, { sites?: Site[] }>} */
const placements = JSON.parse(evaluateJsonnet("import 'models/vehicles/placements.libsonnet'"));
const bound = (/** @type {string} */ vehicle) =>
  (placements[vehicle]?.sites ?? []).flatMap((site) => Object.values(site.openings ?? {})).filter((id) => id !== null);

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
