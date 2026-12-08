// The cargo truck chassis under a tall box body: 7.37 m long, 2.5 m wide, 3.11 m tall, about 8.9 t.
(import 'military_cargo_truck.spec.libsonnet') + {
  boxTop: 3.0625, boxSide: 1.2, boxMass: 1000, boxFloorMass: 250, doorMass: 45, rearDoorOpens: 90, rackMass: 40,
}
