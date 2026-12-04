// @ts-check
// Draws a fabric finish's grain (a material's extras.fabric, written by the export from the finish's `fabric`) over the
// loaded material's flat colour: a weave, twill, knit, felt, leather or rubber pattern that tilts the normal and varies
// the lightness per thread, and folds that darken the cloth. The export carries no texture coordinates, so the pattern
// is laid in the model's own axes, projected along each face's main axis, which on a voxel face is exact. Grain finer
// than a pixel fades out rather than shimmer, so the cloth reads close up and stays quiet at the game's distance. Why
// the grain is drawn rather than baked is in `docs/decisions/0013-fabric-finishes.md`, "Decision".
/**
 * @import { FabricDef } from '@skelly/thing-core/materials'
 * @import { Material, Mesh, Object3D } from 'three'
 */

const KINDS = ['woven', 'twill', 'knit', 'felt', 'leather', 'rubber'];

const VERTEX_HEAD = /* glsl */ `
varying vec3 vFabricPosition;
varying vec3 vFabricNormal;
varying vec3 vFabricU;
varying vec3 vFabricV;
`;

// The plane a face's pattern lies in, by its normal's main axis: [u, v] along the model's axes, v up on a wall.
const PLANE = /* glsl */ `
void fabricPlane(vec3 n, out vec3 u, out vec3 v) {
  vec3 a = abs(n);
  if (a.x >= a.y && a.x >= a.z) { u = vec3(0.0, 0.0, 1.0); v = vec3(0.0, 1.0, 0.0); }
  else if (a.y >= a.z) { u = vec3(1.0, 0.0, 0.0); v = vec3(0.0, 0.0, 1.0); }
  else { u = vec3(1.0, 0.0, 0.0); v = vec3(0.0, 1.0, 0.0); }
}
`;

const VERTEX_BODY = /* glsl */ `
vFabricPosition = position;
vFabricNormal = normal;
vec3 fabricU, fabricV;
fabricPlane(normal, fabricU, fabricV);
vFabricU = normalize((modelViewMatrix * vec4(fabricU, 0.0)).xyz);
vFabricV = normalize((modelViewMatrix * vec4(fabricV, 0.0)).xyz);
`;

// Each kind's pattern at `p`, in repeats of its grain: x is the height across the repeat, 0 to 1, and y the thread's or
// cell's lightness offset, -1 to 1.
const PATTERNS = /* glsl */ `
const float FABRIC_PI = 3.14159265;
float fabricHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fabricHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fabricNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fabricHash(i), fabricHash(i + vec2(1.0, 0.0)), f.x), mix(fabricHash(i + vec2(0.0, 1.0)), fabricHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fabricNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(fabricHash3(i), fabricHash3(i + vec3(1, 0, 0)), f.x), mix(fabricHash3(i + vec3(0, 1, 0)), fabricHash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(fabricHash3(i + vec3(0, 0, 1)), fabricHash3(i + vec3(1, 0, 1)), f.x), mix(fabricHash3(i + vec3(0, 1, 1)), fabricHash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

// The thread on top of one crossing, warp (running along v) or weft, rounded across and bulging over the crossing.
vec2 fabricCrossing(vec2 cell, vec2 f, bool warpUp, float weftLighter) {
  float across = sin(FABRIC_PI * (warpUp ? f.x : f.y));
  float along = sin(FABRIC_PI * (warpUp ? f.y : f.x));
  float thread = warpUp ? cell.x : 4096.0 + cell.y;
  return vec2(across * (0.65 + 0.35 * along), fabricHash(vec2(thread, 7.0)) * 2.0 - 1.0 + (warpUp ? 0.0 : weftLighter));
}

vec2 fabricPattern(vec2 p) {
#if defined(FABRIC_WOVEN)
  vec2 cell = floor(p);
  return fabricCrossing(cell, fract(p), mod(cell.x + cell.y, 2.0) < 1.0, 0.0);
#elif defined(FABRIC_TWILL)
  // A warp-faced two-over-one twill: the warp rides over two weft threads and steps one along per thread, so ribs run
  // diagonally and the paler weft shows between them, as on denim.
  vec2 cell = floor(p);
  return fabricCrossing(cell, fract(p), mod(cell.x - cell.y, 3.0) < 2.0, 1.5);
#elif defined(FABRIC_KNIT)
  // Stockinette: columns of loops, each a pair of legs leaning in to a V.
  vec2 q = vec2(p.x, p.y * 1.4);
  vec2 cell = floor(q), f = fract(q);
  float side = f.x < 0.5 ? 0.0 : 1.0;
  float leg = fract(f.y + abs(f.x - 0.5) * 1.2);
  float across = sin(FABRIC_PI * fract(f.x * 2.0));
  return vec2(across * (0.55 + 0.45 * sin(FABRIC_PI * leg)), fabricHash(vec2(cell.x * 2.0 + side, cell.y)) * 2.0 - 1.0);
#elif defined(FABRIC_FELT)
  // Matted fibres: no structure, only noise over two scales.
  float h = 0.65 * fabricNoise(p) + 0.35 * fabricNoise(p * 2.7 + 13.0);
  return vec2(h, fabricNoise(p * 4.1 + 5.0) * 2.0 - 1.0);
#elif defined(FABRIC_LEATHER)
  // Pebbled grain: raised cells parted by creased valleys, the valleys darker.
  vec2 cell = floor(p), f = fract(p);
  float nearest = 8.0, second = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec2 seed = o + vec2(fabricHash(cell + o), fabricHash(cell + o + 31.0)) - f;
    float d = dot(seed, seed);
    if (d < nearest) { second = nearest; nearest = d; } else if (d < second) second = d;
  }
  float valley = smoothstep(0.0, 0.5, sqrt(second) - sqrt(nearest));
  return vec2(valley, valley - 1.0 + 0.4 * fabricNoise(p * 3.0));
#else
  // Rubber: a fine stipple.
  float h = fabricNoise(p * 1.7);
  return vec2(h, (h - 0.5) * 0.6);
#endif
}
`;

const FRAGMENT_HEAD = /* glsl */ `
${VERTEX_HEAD}
uniform float fabricGrain;
uniform float fabricRelief;
uniform float fabricNoiseShare;
uniform float fabricCrease;
uniform float fabricFold;
${PLANE}
${PATTERNS}
// The narrow side of the patch of surface a pixel covers, at \`p\`: the smaller singular value of p's screen derivatives,
// its square taken as the determinant over the larger eigenvalue, which does not cancel to noise on a grazing face.
float fabricNarrowSide(vec3 p) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  float xx = dot(dx, dx), yy = dot(dy, dy), xy = dot(dx, dy);
  float mean = 0.5 * (xx + yy), spread = sqrt(0.25 * (xx - yy) * (xx - yy) + xy * xy);
  return sqrt(max(xx * yy - xy * xy, 0.0) / max(mean + spread, 1e-30));
}
`;

// The steepest a full-relief grain tilts the surface, as the slope of its threads' sides.
const MAX_SLOPE = 0.9;
// Cells per pixel at which the fine grain has faded out, and at which it starts to.
const FADE = [0.2, 0.45];
// How many repeats a mottle, the slow lightness drift of a yarn, spans; it outlasts the grain at a distance.
const MOTTLE = 9;

// How much longer a fold runs down than across, as cloth hangs.
const DRAPE = 4;

// A face-on pixel's footprint is √2 times its narrow side, so a mottle faded by the narrow side fades face-on where the
// grain's footprint would have it.
const MOTTLE_FADE = FADE.map((cells) => (cells * MOTTLE) / Math.SQRT2);

// After the colour is read: the grain's lightness and the folds' darkening on the diffuse colour. The mottle is one
// field through the model, faded by the footprint's narrow side, which grows with distance alone, so a stepped
// surface does not band; see `docs/decisions/0013-fabric-finishes.md`, "Decision".
const COLOUR = /* glsl */ `
vec3 fabricPlaneU, fabricPlaneV;
fabricPlane(vFabricNormal, fabricPlaneU, fabricPlaneV);
vec2 fabricAt = vec2(dot(vFabricPosition, fabricPlaneU), dot(vFabricPosition, fabricPlaneV)) / fabricGrain;
float fabricFootprint = length(fwidth(fabricAt));
float fabricFine = 1.0 - smoothstep(${FADE[0]}, ${FADE[1]}, fabricFootprint);
float fabricMottleFade = 1.0 - smoothstep(${MOTTLE_FADE[0]}, ${MOTTLE_FADE[1]}, fabricNarrowSide(vFabricPosition) / fabricGrain);
vec2 fabricHere = fabricPattern(fabricAt);
float fabricMottle = fabricNoise3(vFabricPosition / (fabricGrain * ${MOTTLE}.0) + 17.0) * 2.0 - 1.0;
float fabricFolded = smoothstep(0.3, 0.8, 1.0 - fabricNoise3(vFabricPosition * vec3(1.0, ${1 / DRAPE}, 1.0) / fabricFold));
float fabricShade = 1.0 + fabricNoiseShare * (fabricHere.y * fabricFine + fabricMottle * fabricMottleFade) - fabricCrease * fabricFolded;
diffuseColor.rgb *= max(fabricShade, 0.0);
`;

// After the normal is set up: the grain's slope tilts it, read from the pattern a step either way along the plane.
const NORMAL = /* glsl */ `
{
  const float fabricStep = 0.05;
  float hu = fabricPattern(fabricAt + vec2(fabricStep, 0.0)).x - fabricPattern(fabricAt - vec2(fabricStep, 0.0)).x;
  float hv = fabricPattern(fabricAt + vec2(0.0, fabricStep)).x - fabricPattern(fabricAt - vec2(0.0, fabricStep)).x;
  vec2 slope = vec2(hu, hv) / (2.0 * fabricStep) * (${MAX_SLOPE} / FABRIC_PI) * fabricRelief * fabricFine;
  normal = normalize(normal - faceDirection * (slope.x * vFabricU + slope.y * vFabricV));
}
`;

/** @param {string} kind */
const defineOf = (kind) => `FABRIC_${kind.toUpperCase()}`;

// Gives `material` the grain of `fabric`, the extras.fabric of its glTF material, its grain and fold in the units of
// the mesh's own coordinates: metres in an exported model. The program is shared by every material of the same kind;
// each keeps its own numbers.
/**
 * @param {Material} material
 * @param {FabricDef} fabric
 */
export function wearFabric(material, fabric) {
  if (!KINDS.includes(fabric.kind))
    throw new Error(`${material.name}: no fabric kind ${fabric.kind}; the kinds are ${KINDS.join(', ')}`);
  const uniforms = {
    fabricGrain: { value: fabric.grain },
    fabricRelief: { value: fabric.relief },
    fabricNoiseShare: { value: fabric.noise },
    fabricCrease: { value: fabric.crease },
    fabricFold: { value: fabric.fold },
  };
  material.defines = { ...material.defines, [defineOf(fabric.kind)]: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${VERTEX_HEAD}${PLANE}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${VERTEX_BODY}`,
    );
    shader.fragmentShader = `${FRAGMENT_HEAD}${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n${COLOUR}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => `fabric:${fabric.kind}`;
  material.needsUpdate = true;
}

// By its flag rather than its class, so the module imports no three of its own and serves whichever copy drew the model.
/**
 * @param {Object3D} object
 * @returns {object is Mesh}
 */
export const isMesh = (object) => 'isMesh' in object && object.isMesh === true;

// Every material under `object` whose glTF extras declare a fabric gets its grain.
/** @param {Object3D} object */
export function wearFabrics(object) {
  /** @type {Set<Material>} */
  const seen = new Set();
  object.traverse((o) => {
    if (!isMesh(o)) return;
    for (const material of [o.material].flat()) {
      /** @type {FabricDef | undefined} */
      const fabric = material.userData?.fabric;
      if (seen.has(material) || !fabric) continue;
      seen.add(material);
      wearFabric(material, fabric);
    }
  });
}
