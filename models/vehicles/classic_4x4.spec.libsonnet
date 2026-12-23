// A short, upright two-door 4x4 after the 1970s two-door estates: 4.45 m long, 1.8 m wide and 1.8 m tall, with a
// 2.54 m wheelbase, a low waist under deep near-vertical glass, a flat bonnet and a long rear overhang. Metres in the
// vehicle frame.
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
{
  rear: -2.345, front: 2.08, side: 0.9, skin: 0.835, sill: 0.4, floor: 0.52, waist: 1.15625, roof: 1.76,
  // The arches are round-topped. Their crown stands a little over the early two-door's, so the tyres clear it at full
  // bump and the front ones at full lock.
  rearAxle: -1.2, frontAxle: 1.34, arch: 0.46, archTop: 0.88, archRound: true,
  // The A-pillar is the early two-door's slim one, standing back only as far as the windscreen it holds, whose glass is
  // drawn thicker than it is; the door's glass runs forward to it (`changes/`).
  cowl: 0.6, aPost: 0.7, aLean: 0.2, aPillarBack: self.cowl,
  bRear: -0.62, bFront: -0.52, rearDoor: -0.74, rearDoorArch: -0.74,
  // The side glass runs from the door back to a wide C-pillar, which leans forward to the roof and carries an air vent
  // at its foot; the sliding pane's frame splits the glass a little behind its middle.
  cWaist: -1.875, cLean: 0.25, tailWaist: -2.225, dLean: 0.03,
  cVent: { x: [-2.125, -1.90625], y: [1.21875, 1.3125] }, slideFrame: [-1.1875, -1.15625],
  // The side steps in at the waist crease, which runs on from the bonnet's lap, and again under the lower swage.
  sideInsets: [[0, 0.71875], [1.0, self.roof]],
  hatchSide: 0.65625, glassIn: 0.77, glassOut: 0.875, rearFloorFront: -0.74,
  // The floor behind the front seats stands as low as the rear axle allows at full bump, so a rider on the rear bench
  // sits with their head clear of the headliner.
  bootFloor: 0.67,
  // Above the step under the lower swage, so the whole cap lies on one face of the panel.
  filler: { at: [$.rearAxle - 0.74, 0.84375], side: 1 },
  // The glasshouse leans continuously, and its faces across the car stand on voxel lines at the waist: a leaning face
  // crosses the voxel copy's cell centres at heights set by where it stands between two lines, so faces standing
  // alike step in at the same layers, and the glass, its pillars and their seams stair together. The panes meet their
  // frames with no clearance, which would open holes in the voxel copy where a cell centre fell in it.
  continuousCabin: true, paneZ: [0.78125, 0.84375], bHeadZ: [0.8125, 0.875], glazingEdgeGap: 0,
  // The tailgate's lower half stands on the rear bumper's top, and lies open on it level with the load space's floor,
  // which stands its thickness over the sill from the tail to behind the rear bench. The rear bumper's heights are the
  // early two-door's; the front bumper keeps its own (`classic_4x4.pressings.libsonnet`).
  rearSill: 0.8125, bumperLow: 0.65625 - self.lift, bumperTop: self.rearSill - self.lift,
  loadDeck: { front: -1.4375, top: 0.875 },
  // The bonnet stays two voxels over the waist as far forward as the V8 under it reaches, then falls toward the nose as
  // the early two-door's does; its top at the nose lands on a voxel line, so the slam panel's header meets it as on
  // every car of the body.
  hoodBack: 1.21875, hoodBreak: 1.605, hoodFall: 0.3125, lampTop: 1.0625,
  tumble: 0.0625, lift: 0.22, slamHalf: 0.835, twoDoor: true, archLiner: true, bumperPaint: 'steel-bright',
  // The wheels stand on their tyres, 1.486 m apart across the car.
  hub: (import 'spare-carrier.libsonnet').wheels.wheel_205r16.outer, wheelZ: 1.486 / 2,
  // At the 35-degree inner lock that an 11.3 m turning circle gives on this wheelbase and track, a front tyre swung
  // about its swivel housing comes within 0.42 m of the centreline, no higher than its top. The front arch's inner wall,
  // the chassis legs and the inner wings stand inboard of that, and stop under the engine's exhaust manifolds.
  frontWell: { face: 0.40625, top: 0.78 }, railHalf: 0.375, legOuter: 0.40625, towerOuter: 0.40625, towerTop: 0.84,
  // The body sits on a separate ladder chassis, whose front rails stand where the legs would (`classic_4x4.chassis.libsonnet`).
  ladderChassis: true,
  // The frame's datum, the centre rails' underside (the alignment drawing's DD), stands on the exhaust's pipes beside
  // it, and the rails rise from it to their scaled depth. The front floor's pan lies on them, about a voxel under the
  // floor's top, where the shared body would hang it down to its own underbody line (`changes/`).
  frame: { datum: 0.34, depth: 0.15 },
  floorPanFoot: self.frame.datum + self.frame.depth,
  // The axles' pinions stand under the hubs' line, where each axle's shaft meets it. The gearbox carries its transfer
  // case behind and under it, on its right as the early two-door's did (Autocar 1970), which is the near side: the rear
  // shaft leaves the case on the centreline and falls to the rear axle's pinion, and the front shaft leaves an output on
  // the near side, low beside the case, straight forward to the front axle's differential beside the sump. The case's
  // underside is the lowest point under the middle of the car, standing at the ground clearance Rover's 1972 brochure
  // gives there; the brochure doesn't say which part is lowest. Each output stands `transferOutputHalf` round its shaft,
  // so the rear one's shaft leaves at `rearOutputY`.
  pinionY: self.hub - 0.072, centreClearance: 0.32, gearboxBase: 0.45, transferX: [0.1, 0.5],
  transferOutputHalf: 0.06, rearOutputY: self.centreClearance + self.transferOutputHalf,
  paint: 'paint-cream',
  // The kerb weight the car is held to, and the range of its total and of the share on its front axle the owner ruled:
  // Rover's 1972 brochure's two-door "unladen plus 5 gallons fuel", split evenly, moved to this car's 90 % tank and tow
  // hitch (`changes/`).
  kerb: { kg: 1785, range: [1749.1, 1820.5], frontShare: [0.452, 0.492] },
  // The shared body's parts this car keeps weigh what they draw. The shell's painted outside is the alloy skin alone
  // where the steel frame behind it is drawn: the trim's steel inner wings and load-space sides behind the quarters, and
  // the cant rails and the roof's headers and bows (`classic_4x4.roof.libsonnet`) under the roof. The rear panel and the
  // C and D pillars, whose frame is not drawn, are the skin on a whole steel sheet, an estimated full-sheet surrogate
  // for that frame, and the bulkheads, inner wings and front panel are the frame alone. The early car's lower rear
  // quarters are steel (a period compilation, read only through a summary, `changes/`), taken
  // as the side aft of the rear wheel arch below the step at the arch's top, its corner round the arch, and the tail
  // under the lamp. The trim also draws the moulded vent behind the side glass. Its pillars, cant rails and sills are the frame's closed sections, the sills with no skin over them. The rear
  // body's floor and load deck are aluminium. Every pane sits in its glazing rubber, and every painted panel carries its
  // paint. The slam panel carries the horns and the headlining its handle, as undrawn mass
  // (`classic_4x4.fittings.libsonnet`); the sun visors and the interior mirror are drawn, so they are weighed as parts of
  // their own (`classic_4x4.roof.libsonnet`). A door's skin also weighs on a whole steel sheet, as nothing behind it but its
  // moulded trim and hardware is drawn.
  partMaterials: {
    local steelOnly = ['bulkhead_near', 'bulkhead_far', 'bulkhead_over_tunnel', 'strut_tower_near', 'strut_tower_far', 'slam_panel', 'slam_header'],
    local members = ['a_post_0', 'a_post_1', 'a_post_2', 'a_pillar', 'b_pillar', 'b_pillar_head', 'cant_rail'],
    local sides(ids) = [id + side for id in ids for side in ['_near', '_far']],
    local rearFloor = ['rear_floor', 'load_deck'] + sides(['rear_floor_aft', 'load_deck_aft']),
    local unframed = ['rear_panel'] + sides(['c_pillar', 'd_pillar']),
    local corner = ['quarter_corner_aft_' + i for i in ['0_0', '0_1', '1_0', '1_1', '2', '3', '4', '5']],
    local lowerRearQuarters = sides(['quarter_rear_0', 'quarter_rear_1', 'tail_out_0', 'tail_under'] + corner),
    _shell: {
      slots: { paint: m.painted(m.alloySkin), pan: m.steelPanel, trim: m.steelPanel, carpet: m.floorMat, headliner: m.headlining, glass: m.sealedGlass },
      pieces: { [id]: m.painted(m.bodySide) for id in unframed }
              + { [id]: m.painted(m.steelPanel) for id in steelOnly + lowerRearQuarters }
              + { [id]: m.painted(m.skinnedMember) for id in sides(members) }
              + { [id]: m.painted(m.frameMember) for id in sides(['sill']) }
              + { [id]: m.corrugatedFloor for id in rearFloor }
              + { c_vent_near: m.plasticTrim, c_vent_far: m.plasticTrim }
              + { slam_panel: m.painted(m.steelPanel) + { itemsKg: fittings.horns }, headliner: m.headlining + { itemsKg: fittings.roofTrim } },
    },
    _windscreen: { slots: { glass: m.sealedGlass } },
    _front_door: { slots: { paint: m.painted(m.bodySide), trim: m.plasticTrim, glass: m.sealedGlass } },
    _tail_lamp: { slots: { lens: m.plasticTrim } },
  },
}
