// The source paths of this repository that skelly, a consumer, reads directly because no `exports` map declares them.
// A listed path moves only with a change note: tools/test/consumer-paths.test.mjs fails when one is missing, loses a
// listed name or stops evaluating, and tools/changelog.mjs makes a change to this list require a note, even from a PR
// labelled no-changelog. An unlisted path is the importer's risk. A trailing slash marks a folder; a Jsonnet file must
// evaluate and holds the `fields` consumers read; a module holds the `exports` they import.

/** @typedef {{ path: string, fields?: string[], exports?: string[], specifier?: string }} ConsumerPath */

/** @type {readonly ConsumerPath[]} */
export const CONSUMER_PATHS = [
  // skelly's simulation fingerprint labels every file a runtime import reaches by one of these roots and throws on a
  // file outside them. Today the one file it reaches in models/ is the generated finishes.json, through thing-core's
  // materials.ts.
  { path: 'models/' },
  { path: 'tools/packages/construct/src/' },
  { path: 'tools/packages/motion/src/' },
  { path: 'tools/packages/surfaces/src/' },
  { path: 'tools/packages/thing-core/src/' },

  // skelly indexes this by the material id of each finish in the library, so every such id must be one of its keys; the
  // test holds that against the finish library.
  { path: 'models/finishes.jsonnet' },
  { path: 'models/guns/tables/catalogue.jsonnet', fields: ['parts'] },
  { path: 'models/mobs/leaper/ragdoll.jsonnet', fields: ['groups'] },
  { path: 'models/poses/press-check.libsonnet', fields: ['easing', 'frames', 'rifle'] },

  // skelly lists the root and every folder of the packages as its workspaces, and runs sources.mjs as its postinstall,
  // which installs the compiler into jsonnet/bin; its CI caches that folder, keyed on runtime.json. The Jsonnet entries
  // above install the compiler on first use, so the folder exists by the time the test reaches it.
  { path: 'tools/package.json' },
  { path: 'tools/packages/' },
  { path: 'tools/sources.mjs' },
  { path: 'tools/jsonnet/runtime.json' },
  { path: 'tools/jsonnet/bin/' },

  {
    path: 'tools/actorCompose.mjs',
    exports: [
      'applyHeadYaw',
      'applyJointDelta',
      'applyMotion',
      'applyOverlay',
      'decodeFrame',
      'sampleClip',
      'walkToIdle',
    ],
  },
  { path: 'tools/recipes.mjs', exports: ['readRecipes'] },
  { path: 'tools/packages/mobgen/src/core/pose.ts', exports: ['boneTransforms'] },
  // `specifier` is the package export that reaches the same file. skelly's things contract test still imports the deep
  // path, which stays listed until it switches to the specifier, which is the owner's call to ask skelly.
  {
    path: 'tools/packages/thing-core/src/mass.ts',
    exports: ['modelMassKg'],
    specifier: '@skelly/thing-core/mass',
  },
];
