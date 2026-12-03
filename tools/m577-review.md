# M577 silhouette review

`models/vehicles/m577_apc.libsonnet` is a separate exterior blockout, not a completed or surveyed film-prop replica. It does not replace `apc` or either security walker. Sixteen rigid model rows assemble at twenty-four sites.

From the repository root:

```sh
node tools/m577-review.mjs --reference /absolute/path/to/downloaded-reference.webp
node --test tools/test/m577.test.mjs
```

The optional reference image is used only in the ignored local gallery; omit `--reference` to build clean views without original pixels. The source URL and picked pixel landmarks are in `models/vehicles/m577_apc.reference.json`. The provided illustration has 500×500 pixels, with quarter and near-side views, not a calibrated elevation. Do not substitute a different image without re-picking landmarks.

The tool refreshes Jsonnet inputs **before** importing the catalogue, exports the actual production GLBs/metadata into `built/m577-apc-review/`, and renders `look/m577-apc/`. `--built` and `--out` override these roots. Its gallery includes clean side/front/quarter/rear/top and body-only images, rear-track and rail-side close-ups, exploded assembly, source-datum camera registration applied to the GLBs, and optional reference/overlay/landmark images. Green circles mark picked image positions; red crosses mark registered source datums. A small landmark residual is **not** a whole-shape likeness certificate. Inspect the clean views as well as the overlay.

The nominal 1.50 m wheel diameter is an authoring scale hypothesis. Width, hidden geometry and the illustration's correspondence to film-prop versions remain provisional. Masses are export-validation allocations, not surveyed prop/component masses. Broad dark service panels, hatch, weapons and rail assembly are rough exterior envelopes. There are no interiors, final greebles, working suspension, steering, firing, rail motion or animated doors.

Tests independently sample source solids for static tyre/body separation and fitting contact, compare every exported solid's bounds/frame against source geometry, retain a conservative baked-box vertical crown gap, and verify canonical placements. The rail running path must also retain at least one voxel of conservative exported-box separation from the hull. Only four explicitly named stand-off feet are exempt from that separation check; source tests verify each foot seats on the hull and connects to the rail without penetrating the armour. Lowered-hull and forward-shifted rail negative fixtures must fail. The tests are geometric checks, not load or motion certification. The complete repository build and full tools suite are separate checks; the focused review does not claim to run them.
