// Shared centre-datum probe brake class for wheel-kit and voxel tests: keeps light's axial thicknesses and hub
// (0.085 m) under the centre datum, with shrunk disc/caliper radii so the 60-degree caliper clears the 16-inch lattice
// bore strictly (outer 0.125 m <= 4 * grain).
local k = import 'models/vehicles/kit.libsonnet';
local classes = import 'models/vehicles/wheel-classes.libsonnet';

{
  disc: classes.light.disc + {
    mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
    disc+: { id: 'probe_centre_disc', radius: 0.105 },
    caliper+: { id: 'probe_centre_caliper', inner: 0.090, outer: 0.125 },
  },
  drum: classes.light.drum + {
    mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
    drum+: { id: 'probe_centre_drum' },
    backingPlate+: { id: 'probe_centre_plate' },
    shoes+: { id: 'probe_centre_shoes' },
    wheelCylinder+: { id: 'probe_centre_cyl' },
    shoeAssembly+: { id: 'probe_centre_shoe_assembly' },
  },
}
