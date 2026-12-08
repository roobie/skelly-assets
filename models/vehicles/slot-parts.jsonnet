// What the stowage check reads of the vehicles, compiled to a twin (tools/sources.mjs) so a build reuses it until a
// file it imports changes; tools/stowage.mjs, readSlotParts, gives its shape. Only rows with slots are manifested,
// which keeps the evaluation cheap.
{
  grain: (import 'models/voxel-grains.libsonnet').classes.vehicle.grain,
  parts: (import 'models/stowage.libsonnet').slotParts(std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'))),
}
