// What a player looking down through each upward opening is to find there, kept by hand for the whole build's check
// (tools/openings.mjs, `underHatchProblems`), so that a roof opening added, moved or dropped fails this list instead of
// shipping a hatch over an engine. It is keyed by vehicle or blueprint, then by the opening's owner site and port. An
// opening that serves no seat says why.

/** @type {Readonly<Record<string, Readonly<Record<string, import('./openings.mjs').Served>>>>} */
export const SERVED_OPENINGS = {
  cv9040: {
    'roof.driver_hatch': { seats: ['driver_seat'] },
    // The hatch spans both rear seat pairs under it, and its middle is the aisle between them.
    'roof.troop_hatch': { seats: ['troop_seat_0_near', 'troop_seat_0_far', 'troop_seat_1_near', 'troop_seat_1_far'] },
    'turret.commander_hatch': { indirect: 'the turret crew has no seat sites' },
    'turret.gunner_hatch': { indirect: 'the turret crew has no seat sites' },
  },
  apc: {
    'roof.driver_hatch': { seats: ['driver_seat'] },
    'roof.squad_hatch_near': { seats: ['bench_near'] },
    'roof.squad_hatch_far': { seats: ['bench_far'] },
    'turret.turret_hatch': { indirect: 'the turret gunner has no seat site' },
  },
  apc_scifi_wheeled: {
    'roof.hatch_near': { indirect: 'it opens over the aisle, inboard of the benches; the squad enters by the ramp' },
    'roof.hatch_far': { indirect: 'it opens over the aisle, inboard of the benches; the squad enters by the ramp' },
  },
  light_tactical_vehicle: {
    'hull.roof_hatch': { indirect: 'the ring opens between the seats for a standing gunner, who has no seat' },
  },
};
