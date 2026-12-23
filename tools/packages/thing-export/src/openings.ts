// A model entry's openings and fillers, taken from the port metadata the GLB writer gives its port nodes, so a consumer reading the
// sidecar sees the volumes the file holds; see `docs/decisions/0028-vehicle-openings.md` and
// `docs/decisions/0030-vehicle-fillers.md`.

import type { Vec3 } from '@skelly/construct/foundation/math.ts';
import type { Fillers, Openings } from '@skelly/thing-core/schema';
import type { ExportPortMetadata } from './exportTypes.ts';

/** The mount of every opening port; see `models/vehicles/opening.libsonnet`, `mount`. */
export const OPENING_MOUNT = 'opening';
/** The mount of every filler port; see `models/vehicles/filler.libsonnet`, `mount`. */
export const FILLER_MOUNT = 'filler';

/** The port metadata of one mount as sidecar entries, in metres, each named by its port id alone. */
const volumePorts = (ports: readonly ExportPortMetadata[], wanted: string, metresPerUnit: number) => {
  const metres = (v: Vec3): Vec3 => [v[0] * metresPerUnit, v[1] * metresPerUnit, v[2] * metresPerUnit];
  return ports
    .filter(({ mount }) => mount === wanted)
    .map(({ id, envelope, exit, frame: { position, normal, up } }) => {
      if (envelope === undefined) {
        throw new Error(`${wanted} ${id} has no envelope`);
      }
      return {
        // The writer joins the part id to the port id.
        id: id.slice(id.indexOf('.') + 1),
        frame: { position: metres(position), normal, up },
        envelope: { min: metres(envelope.min), max: metres(envelope.max) },
        ...(exit === undefined ? {} : { exit }),
      };
    });
};

/** The model entry's openings from the file's port metadata (`GlbExportResult`, `ports`), or undefined without any. */
export const modelOpenings = (ports: readonly ExportPortMetadata[], metresPerUnit: number): Openings | undefined => {
  const openings = volumePorts(ports, OPENING_MOUNT, metresPerUnit);
  return openings.length > 0 ? openings : undefined;
};

/** The model entry's fillers, as `modelOpenings` gives its openings. */
export const modelFillers = (ports: readonly ExportPortMetadata[], metresPerUnit: number): Fillers | undefined => {
  const fillers = volumePorts(ports, FILLER_MOUNT, metresPerUnit);
  return fillers.length > 0 ? fillers : undefined;
};
