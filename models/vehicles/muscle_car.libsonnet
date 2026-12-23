local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local vehicle = import 'muscle_car.placements.libsonnet';
local s = import 'muscle_car.spec.libsonnet';
frame.vehicleRows({ tags: { 'vehicle-body': ['car'] } }, k.namedPaintAreas((import 'car-body.libsonnet').rows('muscle_car', vehicle.title, s), ['stripe']))
