// Which vehicle parts may sink into which, and how far. A fit is a reason and the exact pairs of roles it is true of:
// `[seated, into, depth]` says that a part at a site of role `seated` sits in a part at a site of role `into` up to
// `depth` metres, in either direction and for every vehicle, because of the fit's reason `why`. A role is a site id
// without its `_near` / `_far` side and its number, so `wheel_front_near` and `wheel_front_far` are both
// `wheel_front`, and a role is named exactly, not by a pattern. Two parts at different sites overlap only when they
// sink more than one voxel grain into each other (`tools/siteOverlap.mjs`), and a pair covers an overlap no deeper
// than its depth. A pair that no vehicle overlaps on, that is far deeper than any vehicle's overlap, that names a role
// no drawn site has, or that two fits list is reported. The reasons for the rule are in
// `docs/decisions/0014-site-overlap.md`.
local fit(why, pairs) = { why: why, pairs: pairs };
{
  fits: [
    fit(
      'A wheel is set over the hub of its axle, strut or gear leg, so the solids share the hub, and an inner twin wheel over the beam that runs on through it to the outer hub.',
      [
      ['front_wheel', 'front_axle', 0.124],
      ['front_wheel', 'front_strut', 0.037],
      ['main_wheel', 'gear_strut', 0.06],
      ['middle_wheel', 'rear_axle', 0.091],
      ['rear_inner_wheel', 'rear_axle', 0.141],
      ['rear_wheel', 'rear_axle', 0.125],
      ['rear_wheel', 'shock', 0.055],
      ['wheel', 'axle', 0.065],
      ],
    ),
    fit(
      'A brake disc, or a drum brake\'s drum and backing plate, is set on the hub of its axle, and a twin wheel\'s inner brake is threaded onto the beam that runs on through it to the outer hub.',
      [
      ['aft_rear_inner_wheel_brake_disc', 'aft_rear_axle', 0.141],
      ['front_wheel_brake_disc', 'front_axle', 0.055],
      ['front_wheel_brake_shoes', 'front_axle', 0.078],
      ['rear_inner_wheel_brake_disc', 'rear_axle', 0.141],
      ['rear_inner_wheel_brake_drum', 'rear_axle', 0.161],
      ['rear_inner_wheel_brake_shoes', 'rear_axle', 0.313],
      ['rear_wheel_brake_disc', 'rear_axle', 0.055],
      ['rear_wheel_brake_shoes', 'rear_axle', 0.034],
      ],
    ),
    fit(
      'A beam axle\'s diff housing and spring seats run into the rails or floor above it, and its beam through the arch liners, which are not cut for it.',
      [
      ['axle', 'belly', 0.092],
      ['axle', 'chassis', 0.065],
      ['front_axle', 'frame', 0.085],
      ['front_axle', 'front_pivot', 0.065],
      ['front_axle', 'shell', 0.065],
      ['rear_axle', 'frame', 0.095],
      ['rear_axle', 'rear_body', 0.065],
      ['rear_axle', 'shell', 0.147],
      ],
    ),
    fit(
      'A shaft ends inside the unit it drives or the shaft it joins.',
      [
      ['aft_prop_shaft', 'aft_gearbox', 0.037],
      ['aft_prop_shaft', 'aft_rear_axle', 0.04],
      ['front_prop_shaft', 'front_axle', 0.04],
      ['inter_axle_shaft', 'rear_axle', 0.04],
      ['prop_shaft', 'gearbox', 0.04],
      ['prop_shaft', 'motor', 0.04],
      ['prop_shaft', 'prop_shaft', 0.04],
      ['prop_shaft', 'rear_axle', 0.04],
      ['prop_shaft', 'rear_prop_shaft', 0.04],
      ['prop_shaft', 'transfer_case', 0.04],
      ['rear_prop_shaft', 'rear_axle', 0.04],
      ],
    ),
    fit(
      'An exhaust starts at the engine and is hung from the body, so it shares a little volume with what it leaves and hangs from.',
      [
      ['catalytic_converter', 'shell', 0.064],
      ['exhaust', 'engine', 0.065],
      ['exhaust', 'frame', 0.085],
      ['exhaust', 'shell', 0.085],
      ],
    ),
    fit(
      'The engine sits in its bay: its sump and mounts run into the rails, axle and bonnet around it.',
      [
      ['engine', 'bonnet', 0.155],
      ['engine', 'cab', 0.067],
      ['engine', 'frame', 0.07],
      ['engine', 'front_bumper', 0.068],
      ['engine', 'fuselage', 0.055],
      ['engine', 'gearbox', 0.115],
      ],
    ),
    fit(
      'A car\'s engine stands in its bay with its sump in the nose pan under it, which the shell draws as a solid slab.',
      [
      ['engine', 'shell', 0.041],
      ],
    ),
    fit(
      'The gearbox sits in the tunnel or bay between the rails: its case runs into the surrounding body block.',
      [
      ['gearbox', 'bonnet', 0.085],
      ['gearbox', 'cab', 0.181],
      ['gearbox', 'frame', 0.065],
      ['gearbox', 'shell', 0.181],
      ['gearbox', 'tub', 0.065],
      ],
    ),
    fit(
      'The dashboard is a block that fills the cowl of the cabin shell and the tunnel below it.',
      [
      ['dashboard', 'gearbox', 0.19],
      ['dashboard', 'shell', 0.245],
      ['dashboard', 'steering_column', 0.065],
      ],
    ),
    fit(
      'A fuel tank is slung in the rails or under the floor, so its shell runs into them.',
      [
      ['fuel_tank', 'belly', 0.068],
      ['fuel_tank', 'body_floor', 0.049],
      ['fuel_tank', 'box_floor', 0.037],
      ['fuel_tank', 'chassis', 0.151],
      ['fuel_tank', 'frame', 0.151],
      ['fuel_tank', 'rear_bench', 0.063],
      ['fuel_tank', 'shell', 0.151],
      ['tank', 'frame', 0.059],
      ],
    ),
    fit(
      'The radiator stands in its opening and the panels around it close over its frame.',
      [
      ['radiator', 'body', 0.065],
      ['radiator', 'bonnet', 0.065],
      ['radiator', 'cab', 0.055],
      ['radiator', 'chassis', 0.065],
      ['radiator', 'hood', 0.065],
      ['radiator', 'house', 0.065],
      ['radiator', 'shell', 0.065],
      ],
    ),
    fit(
      'The front bumper is a block let into the nose of the shell and the wings\' noses, with the radiator and the push bar behind it.',
      [
      ['front_bumper', 'front_wing', 0.038],
      ['front_bumper', 'push_bar', 0.065],
      ['front_bumper', 'shell', 0.059],
      ],
    ),
    fit(
      'The rear bumper wraps the end of the body and the exhaust tip.',
      [
      ['rear_bumper', 'exhaust', 0.055],
      ['rear_bumper', 'shell', 0.101],
      ],
    ),
    fit(
      'A door closes into the edge of the shell, whose frame is drawn to the same line, and its glass stands in the pillar\'s channel.',
      [
      ['front_door', 'shell', 0.078],
      ],
    ),
    fit(
      'A windscreen or window pane and its frame are let into the shell\'s pillars.',
      [
      ['pane', 'shell', 0.032],
      ['screen_frame', 'near_side', 0.058],
      ['windscreen', 'shell', 0.069],
      ['windscreen_frame', 'far_side', 0.051],
      ['windscreen_frame', 'near_side', 0.051],
      ['windscreen_frame', 'roof', 0.051],
      ],
    ),
    fit(
      'A seat or bench base is let into the floor, tunnel, tub, tank or frame it stands on.',
      [
      ['bench', 'cab', 0.13],
      ['facing_seat', 'shell', 0.141],
      ['front_seat', 'tub', 0.055],
      ['rear_bench', 'shell', 0.141],
      ['saddle', 'frame', 0.054],
      ['seat', 'shell', 0.055],
      ['seat', 'tank', 0.05],
      ],
    ),
    fit(
      'The destination sign is let into the roof line of the bus shell.',
      [
      ['destination_sign', 'shell', 0.084],
      ],
    ),
    fit(
      'A headlamp or lamp is let into the panel or frame that carries it.',
      [
      ['headlamp', 'frame', 0.054],
      ['headlamp', 'front_panel', 0.055],
      ['headlamp', 'hull', 0.055],
      ['landing_lamp', 'belly', 0.068],
      ['searchlight', 'belly', 0.054],
      ['tail_lamp', 'shell', 0.065],
      ['tail_lamp', 'tail_door', 0.055],
      ],
    ),
    fit(
      'A front panel or bonnet closes over the shell\'s edge, its grille and the engine\'s top.',
      [
      ['bonnet', 'chassis', 0.055],
      ['bonnet', 'cooling_fan', 0.053],
      ['bonnet', 'grille', 0.055],
      ['bonnet', 'radiator_hose_upper', 0.04],
      ['bonnet', 'shell', 0.071],
      ['front_panel', 'shell', 0.054],
      ],
    ),
    fit(
      'A partition, bulkhead or floor is let into the walls it divides.',
      [
      ['bed_floor', 'bed_side', 0.055],
      ['body_floor', 'body_side', 0.055],
      ['body_front', 'body_side', 0.065],
      ['box_floor', 'box_front', 0.055],
      ['breast_bar', 'partition', 0.065],
      ['cockpit_bulkhead', 'load_floor', 0.08],
      ['dash', 'shell', 0.068],
      ['floor', 'near_side', 0.065],
      ['floor', 'side', 0.055],
      ['tub_floor', 'tub_side', 0.058],
      ],
    ),
    fit(
      'Side walls are let into the roof, floor and end panels they join.',
      [
      ['back', 'far_side', 0.066],
      ['back', 'near_side', 0.066],
      ['back', 'roof', 0.068],
      ['far_side', 'front', 0.065],
      ['far_side', 'roof', 0.068],
      ['front', 'roof', 0.068],
      ['near_side', 'front', 0.065],
      ['near_side', 'roof', 0.068],
      ['rear', 'roof', 0.068],
      ['side', 'roof', 0.092],
      ],
    ),
    fit(
      'A cladding plate or bolster is laid over the post it covers.',
      [
      ['bolster', 'stake', 0.065],
      ['plate', 'side', 0.067],
      ],
    ),
    fit(
      'A part bolted to the rails sits a few centimetres into them.',
      [
      ['air_box', 'chassis', 0.065],
      ['backfill_blade', 'chassis', 0.065],
      ['bumper', 'chassis', 0.085],
      ['cab_back', 'chassis', 0.065],
      ['grille', 'chassis', 0.065],
      ['hitch', 'chassis', 0.065],
      ['radiator_hose_lower', 'chassis', 0.044],
      ['rear_step', 'chassis', 0.085],
      ['resting_leg', 'chassis', 0.04],
      ['starter_motor', 'frame', 0.065],
      ['steering_box', 'frame', 0.085],
      ['tow_hitch', 'frame', 0.065],
      ],
    ),
    fit(
      'A hull plate or hood closes over the hull edge.',
      [
      ['glacis', 'hull', 0.065],
      ['hood', 'hull', 0.045],
      ['roof', 'hull', 0.065],
      ],
    ),
    fit(
      'A tail boom takes its rotor, fin and cone, and the fairings run into it.',
      [
      ['tail_boom', 'cabin_rear', 0.065],
      ['tail_boom', 'engine_cowl', 0.09],
      ['tail_boom', 'rear_fairing', 0.066],
      ['tail_boom', 'tail_cone', 0.065],
      ['tail_boom', 'tail_rotor', 0.065],
      ['tail_boom', 'tail_surfaces', 0.125],
      ],
    ),
    fit(
      'A rotor is set on its mast and a gearbox on the mast or pylon it drives.',
      [
      ['front_gearbox', 'front_mast', 0.097],
      ['front_gearbox', 'front_pylon', 0.094],
      ['front_rotor', 'front_mast', 0.097],
      ['main_rotor', 'mast', 0.095],
      ['rear_gearbox', 'rear_mast', 0.097],
      ['rear_gearbox', 'rear_pylon', 0.095],
      ['rear_rotor', 'rear_mast', 0.092],
      ],
    ),
    fit(
      'Engine cowls, fairings, roofs and pylons are drawn solid over the gearbox, turbine or mast they enclose, and close over the airframe and each other.',
      [
      ['cabin_rear', 'engine_cowl', 0.055],
      ['main_gearbox', 'engine_cowl', 0.207],
      ['main_gearbox', 'engine_cowling', 0.13],
      ['main_gearbox', 'rear_fairing', 0.05],
      ['main_gearbox', 'roof', 0.063],
      ['mast', 'engine_cowl', 0.071],
      ['mast', 'rear_fairing', 0.055],
      ['rear_fairing', 'engine_cowl', 0.067],
      ['roof', 'engine_cowl', 0.068],
      ['roof', 'engine_cowling', 0.099],
      ['tail_cone', 'engine_cowling', 0.099],
      ['turbine', 'cabin_rear', 0.044],
      ['turbine', 'engine_cowl', 0.068],
      ['turbine', 'engine_cowling', 0.069],
      ['turbine', 'rear_fairing', 0.067],
      ['turbine', 'rear_pylon', 0.181],
      ['turbine', 'roof', 0.056],
      ['turbine', 'tail_section', 0.065],
      ],
    ),
    fit(
      'A canopy and its frame close onto the seats and the fairing.',
      [
      ['canopy', 'canopy_frame', 0.065],
      ['canopy', 'rear_fairing', 0.055],
      ['canopy', 'seat_frame', 0.055],
      ['canopy_frame', 'rear_fairing', 0.067],
      ],
    ),
    fit(
      'A skid, sponson, pylon, window or tail part is let into the airframe part it is mounted on.',
      [
      ['cabin_windows', 'fuselage', 0.094],
      ['cowling', 'fuselage', 0.089],
      ['front_pylon', 'cockpit_bulkhead', 0.053],
      ['front_pylon', 'fuselage', 0.094],
      ['rear_pylon', 'fuselage', 0.1],
      ['rear_pylon', 'tail_section', 0.092],
      ['skids', 'belly', 0.063],
      ['skids', 'rear_fairing', 0.062],
      ['sponson', 'belly', 0.058],
      ['sponson', 'fuselage', 0.063],
      ['tail_gear', 'tail_cone', 0.058],
      ['tail_rotor', 'tail_surfaces', 0.044],
      ],
    ),
    fit(
      'A ram\'s end is pinned inside the lug of the part it moves.',
      [
      ['arm_ram', 'arm', 0.079],
      ['arm_ram', 'boom', 0.12],
      ['boom_ram', 'boom', 0.095],
      ['boom_ram', 'house', 0.095],
      ['bucket_ram', 'arm', 0.125],
      ['bucket_ram', 'bucket', 0.071],
      ['lift_ram', 'digging_boom', 0.085],
      ],
    ),
    fit(
      'A pivot, slide, hitch or mount runs its pin, lug or sleeve into the part it turns, slides or hangs on.',
      [
      ['arm', 'bucket', 0.071],
      ['basket', 'insulated_boom', 0.085],
      ['boom', 'mast', 0.066],
      ['boom_stage', 'hook_block', 0.05],
      ['cannon', 'weapon_station', 0.073],
      ['counterweight', 'house', 0.05],
      ['derrick_ram', 'boom_base', 0.034],
      ['drum', 'rear_frame', 0.058],
      ['fork', 'frame', 0.05],
      ['front_yoke', 'platform', 0.087],
      ['header', 'feeder', 0.087],
      ['hydraulics', 'turret', 0.055],
      ['jockey_wheel', 'chassis', 0.035],
      ['launcher', 'weapon_station', 0.08],
      ['lift_arms', 'bucket', 0.063],
      ['lift_arms', 'frame', 0.12],
      ['line', 'boom', 0.035],
      ['lower_boom', 'turret', 0.082],
      ['ram', 'front_bumper', 0.087],
      ['rear_drum', 'rear_yoke', 0.05],
      ['rear_yoke', 'platform', 0.05],
      ['ripper', 'ripper_shank', 0.092],
      ['roller_stand', 'subframe', 0.058],
      ['sling', 'boom_stage', 0.06],
      ['straw_chopper', 'body', 0.06],
      ['swingarm', 'frame', 0.08],
      ],
    ),
    fit(
      'A strut\'s knuckle or arm is pinned into the body it hangs from, and its damper rises through the arch liner to its top mount.',
      [
      ['front_strut', 'shell', 0.086],
      ],
    ),
    fit(
      'A landing-gear stub is set into the wheel rim it carries.',
      [
      ['front_gear', 'front_wheel', 0.04],
      ['main_gear', 'main_wheel', 0.04],
      ['rear_gear', 'rear_wheel', 0.04],
      ],
    ),
    fit(
      'A frame or chassis rail runs into the floor pan, tub, panel or fitting that it carries.',
      [
      ['chassis', 'cab', 0.101],
      ['chassis', 'floor', 0.055],
      ['chassis', 'nose_cap', 0.087],
      ['chassis', 'side', 0.058],
      ['frame', 'cage', 0.05],
      ['frame', 'chain_case', 0.06],
      ['frame', 'leg_shield', 0.059],
      ['frame', 'rear_fenders', 0.055],
      ['frame', 'roll_bar', 0.033],
      ['frame', 'shell', 0.085],
      ['frame', 'tub', 0.065],
      ['subframe', 'tub_floor', 0.08],
      ],
    ),
    fit(
      'A charge port socket is let into the panel or unit casing that carries it.',
      [
      ['charge_port', 'front_wing', 0.06],
      ['charge_port', 'inverter', 0.06],
      ['charge_port', 'rear_body', 0.06],
      ['charge_port', 'shell', 0.06],
      ],
    ),
    fit(
      'A battery pack, engine, gearbox, radiator, motor, or fuel tank with its straps and filler neck is slung under the floor pan above it, which the shell draws as a solid slab.',
      [
      ['aft_fuel_tank', 'aft_shell', 0.08],
      ['aft_gearbox', 'aft_shell', 0.08],
      ['aft_radiator', 'aft_shell', 0.06],
      ['fuel_tank_filler_neck', 'shell', 0.106],
      ['fuel_tank_strap_front', 'shell', 0.131],
      ['fuel_tank_strap_rear', 'shell', 0.131],
      ['motor', 'shell', 0.06],
      ['pack', 'shell', 0.09],
      ],
    ),
    fit(
      'A camera, dome or beacon housing is let into the fairing, belly or casing that carries it.',
      [
      ['beacon', 'rear_gearbox', 0.06],
      ['camera_ball', 'belly', 0.054],
      ['downlink_dome', 'rear_fairing', 0.062],
      ['terrain_camera', 'carrier', 0.06],
      ],
    ),
    fit(
      'A mudguard is let into the deck or body block above the wheel it covers.',
      [
      ['mudguard', 'hopper', 0.036],
      ['mudguard', 'lower_deck', 0.063],
      ],
    ),
    fit(
      'A hybrid motor\'s stator, lead or reducer runs into the axle differential it is coupled to.',
      [
      ['motor', 'rear_axle', 0.054],
      ],
    ),
    fit(
      'A tank barrel is sunk into the saddles that cradle it.',
      [
      ['barrel', 'saddle', 0.08],
      ],
    ),
  ],
}
