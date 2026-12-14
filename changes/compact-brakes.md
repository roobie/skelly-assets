---
type: added
---
Small cars can now carry brakes that sit cleanly inside their wheels in both exports. The light brakes are drawn from the rim's brake face, on a voxel lattice 1.25 mm off the wheel's, so in the voxel export they share cells with it. The new `compact` brakes are drawn from the wheel centre on the wheel's own 31.25 mm lattice, so they touch the rim and hub without cutting into them, and clear the barrel through a full turn.

- Seven brake models: `brake_disc_compact` (5.5 kg), `brake_caliper_compact` (0.8 kg), `brake_drum_compact` (4.9 kg), `brake_shoe_assembly_compact` (2.0 kg), and the shoe assembly's parts `brake_backing_plate_compact` (0.8 kg), `brake_shoes_compact` (1.1 kg) and `brake_wheel_cylinder_compact` (0.1 kg). Masses come from their drawn geometry.
- Six showcase assemblies: disc and drum on `wheel_205_55r16` and `wheel_205_55r16_steel`, and drum only on `wheel_165_65r15` and `wheel_185_60r15`, whose barrels leave the compact caliper 3 mm short of a clear turn.
- A compact brake is offered only to light-class wheels whose face, bore and hub it fits. It never stands in for a light brake: the ids differ.
- Loose `brake_caliper_compact` and `brake_backing_plate_compact` have their origin at the wheel centre, outside their own geometry, so place them by the wheel's sites rather than by their own bounds.
- Every existing wheel, brake, assembly and vehicle is unchanged.

The compact dimensions and fill fractions are estimates, not sourced figures.
