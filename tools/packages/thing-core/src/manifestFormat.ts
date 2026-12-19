// Imports nothing, so the manifest's writer can record the format where the tools' dependencies are not installed.

/**
 * The version of the manifest's shape, which `ManifestSchema` accepts alone. It is raised only when that shape
 * changes, as `docs/decisions/0022-surface-shaders.md` versions the surface contract, so a consumer that reads only
 * release files can refuse a manifest it does not understand.
 */
export const MANIFEST_FORMAT_VERSION = 1;
