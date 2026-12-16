// A model entry's openings, taken from the port metadata the GLB writer gives its port nodes, so a consumer reading the
// sidecar sees the clear volumes the file holds; see `docs/decisions/0028-vehicle-openings.md`.

import type { Vec3 } from '@skelly/construct/foundation/math.ts';
import type { Openings } from '@skelly/thing-core/schema';
import type { ExportPortMetadata } from './exportTypes.ts';

/** The mount of every opening port; see `models/vehicles/opening.libsonnet`, `mount`. */
export const OPENING_MOUNT = 'opening';

/**
 * The model entry's openings from the file's port metadata (`GlbExportResult`, `ports`), in metres, or undefined for a
 * model without opening ports. An opening is named by its port id alone, which the writer joins to its part id.
 */
export const modelOpenings = (ports: readonly ExportPortMetadata[], metresPerUnit: number): Openings | undefined => {
  const metres = (v: Vec3): Vec3 => [v[0] * metresPerUnit, v[1] * metresPerUnit, v[2] * metresPerUnit];
  const openings = ports
    .filter(({ mount }) => mount === OPENING_MOUNT)
    .map(({ id, envelope, exit, frame: { position, normal, up } }) => {
      if (envelope === undefined) {
        throw new Error(`opening ${id} has no envelope`);
      }
      return {
        id: id.slice(id.indexOf('.') + 1),
        frame: { position: metres(position), normal, up },
        envelope: { min: metres(envelope.min), max: metres(envelope.max) },
        ...(exit === undefined ? {} : { exit }),
      };
    });
  return openings.length > 0 ? openings : undefined;
};
