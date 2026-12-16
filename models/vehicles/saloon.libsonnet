local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local opening = import 'opening.libsonnet';
local s = import 'saloon.spec.libsonnet';
local vehicle = import 'saloon.placements.libsonnet';
local electric = import 'electric_saloon.placements.libsonnet';
local hybrid = import 'hybrid_saloon.placements.libsonnet';
local body = (import 'car-body.libsonnet').rows;
// The noses of the two cars derived from this one: this file is what the thing tool indexes for them.
local nose(id, title, over) = [row for row in body(id, title, s + over) if row.id == id + '_front_bumper'];
// A front door's doorway runs from the B-pillar to short of the door's pins, because the door's glass reaches this far
// inboard of them and swings into the cutout as the door opens. It stops at the waist, where the door's skin does: a grain
// higher the open door's glass already stands in the volume, and higher still the shut glass leaves a strip of the
// doorway uncovered at its front edge.
local frontDoorway = { x: [s.bFront, s.cowl - (s.side - s.glassIn)], y: [s.floor, s.waist], inner: s.skin, outer: s.side };
frame.vehicleRows({ tags: { 'vehicle-body': ['car'] } }, opening.fit(body('saloon', vehicle.title, s), 'saloon_shell', opening.doors('front_door', frontDoorway, k.grain))
  + nose('electric_saloon', electric.title, { blankNose: true, noseAccent: 'plastic-green' })
  + nose('hybrid_saloon', hybrid.title, { grilleShut: 0.45, noseAccent: 'plastic-green' }))
