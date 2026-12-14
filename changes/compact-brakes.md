---
type: added
---
Small cars can now carry brakes that sit cleanly inside their wheels in both exports. In the voxel export the light brakes do not: their disc and drum start at the 30 mm rim brake face, 1.25 mm off the wheel's 31.25 mm lattice, so they stand 1.25 mm clear of the rim; their caliper and shoe assembly sit on shifted lattices of their own and share voxels with the disc and drum; and the 165 mm light caliper clashes with the voxel barrel in a turn. The new `compact` brakes are drawn from the wheel centre on the wheel's own lattice, with smaller radii, so in both exports they seat on the rim face, their parts touch without sharing cells, and the barrel clears them through a full turn.

- Seven brake models: `brake_disc_compact` (5.5 kg), `brake_caliper_compact` (0.8 kg), `brake_drum_compact` (4.9 kg), `brake_shoe_assembly_compact` (2.0 kg), and the shoe assembly's parts `brake_backing_plate_compact` (0.8 kg), `brake_shoes_compact` (1.1 kg) and `brake_wheel_cylinder_compact` (0.1 kg). Masses come from their drawn geometry.
- Six showcase assemblies, `<wheel>_compact_<kind>_assembly`: disc and drum on `wheel_205_55r16` and `wheel_205_55r16_steel`, and drum only on `wheel_165_65r15` and `wheel_185_60r15`, whose voxel barrels would catch the compact caliper by 3.1 mm in a turn (the smooth barrels clear it by 25.5 mm).
- A compact brake is offered only to light-class wheels with the 30 mm brake face, whose barrel clears it in both exports and, for the disc, whose hub disc holds its 70 mm hat. It never stands in for a light brake: the ids differ.
- Every compact model has its origin at the wheel centre. On a vehicle, place the fitted parts at their brake sites, which coincide with the wheel's. Placed or spun on its own, a loose part should go by its bounds or centre of mass: the origin lies outside `brake_caliper_compact`, `brake_backing_plate_compact` and `brake_wheel_cylinder_compact`, and in the hollow middle of the shoes.
- Every existing wheel, brake, assembly and vehicle is unchanged.

The 30 mm brake face and 31.25 mm grain are inherited; the compact dimensions, wall gauges and fill fractions are estimates, not sourced figures.
