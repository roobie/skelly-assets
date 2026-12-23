// The schema of manifest.json, which tools/build.mjs writes and tools/check-built.mjs holds every fresh build to. A
// field's meaning is its `description`, so a consumer learns it where it validates, not from a prose string beside it.
import {
  array,
  check,
  description,
  finite,
  type InferOutput,
  integer,
  literal,
  minValue,
  nonEmpty,
  number,
  optional,
  pipe,
  record,
  strictObject,
  strictTuple,
  unknown,
} from 'valibot';
import { FabricSchema } from './fabricSchema.ts';
import { MANIFEST_FORMAT_VERSION } from './manifestFormat.ts';
import { CoversSchema, LabelSchema, SoleLiftSchema } from './modelFields.ts';
import { type DeepReadonly, Id, Name } from './schemaPrimitives.ts';

/** A description of a field, written as the sentences of the prose it was moved from. */
const about = <TInput>(...sentences: string[]) => description<TInput, string>(sentences.join(' '));

const Count = pipe(number(), integer(), minValue(1));
const NonNegative = pipe(number(), finite(), minValue(0));
const Terms = pipe(array(Name), nonEmpty('lists no term'));
const Tags = record(Name, Terms);

const CompanionSchema = strictObject({ pack: Name, path: Name });

const CreditsSchema = pipe(
  strictObject({ author: Name, licence: Name }),
  about('From REUSE.toml: the last annotation whose path matches the built file names its author and licence.'),
);

const WornOnSchema = strictObject({
  part: pipe(
    Name,
    about(
      "The doll part it sits on, named as the player doll names it. On any doll's rig, the bones that wear it are",
      'those whose bind.wears.part is that name (with bind.side, where wornOn names a side), so a consumer seats it on',
      "those bones without a map of one doll's parts onto another's.",
    ),
  ),
  both: optional(
    pipe(
      literal(true),
      about("A wearable with no worn pieces sits across both copies of the doll's part, where it has two."),
    ),
  ),
  side: optional(
    pipe(
      Name,
      about(
        'A wearable with no worn pieces sits whole on one copy of the part, which side names where the doll has two',
        "(the bind.side of that copy's bone).",
      ),
    ),
  ),
  anchor: optional(
    pipe(
      Name,
      about(
        'A wearable with no worn pieces has its own anchor of that name, or its origin if it has none, go to the',
        "anchor of that name on the doll's bust, the model at the rig's first doll site, an anchor that lies on",
        'the part.',
      ),
    ),
  ),
});

const SmoothSchema = pipe(
  CompanionSchema,
  about(
    'The same model drawn as its authored meshes rather than voxels: the GLB at path under pack, a pack of its own',
    "that depends on the model's. Every other field of the entry, and the sidecar, is the voxel file's, so massKg and",
    'volumeM3 weigh the voxels and every solid-derived anchor, grip and collision shape is placed on them, within half',
    "the model's voxel grain of the smooth surface; building placement datums are instead authored coordinates shared",
    'by both representations; the copy has the same part nodes, skin and piece regions. A model drawn only as voxels,',
    'such as a mob or a severed part, has none.',
  ),
);

const RiggedSchema = pipe(
  CompanionSchema,
  about(
    'On a mob, the same GLB skinned to a joint per body bone, each clip of its clips file a glTF animation named by',
    "its path through the file: the GLB at path under pack, a pack of its own that depends on the mob's.",
    "A clip composed over another pose or a live clock is keyed over its stance's idle with side 1 at the mob's walk",
    "speed, as each animation's extras.baked states. The mesh's colour holds no emissive, which with the bone,",
    'crowd emission, cell, paint and wear region data has an attribute of its own, in the plain GLB as in this one:',
    "_EMISSIVE, _BONE, _CROWD_EMISSION, _CELL, _PAINT and _WEAR_REGION (a dressable body's index into its node's",
    "extras.wearRegions, as its sidecar's wearRegions lists them, or zero where no garment hides the face).",
  ),
);

const CutSchema = pipe(
  strictObject({
    mob: Name,
    bone: Name,
    without: array(Name),
    index: Name,
  }),
  about(
    'On a severed part: mob is the mob type and bone the bone it is cut at; without the cut points below it already',
    "gone when it is cut, given by their top-most ones; index its pack's severed index, which holds every cut point's",
    'parts by mob type and bone, each with those cut points and its neutral model sidecar, so a game finds the item',
    'each cut leaves from the bone it severs and the cut points already gone below it, and no mass that already left',
    "as another part is counted twice. Every variant of the type shares the type's parts. A painted part's COLOR_0",
    'holds its voxel shade clamped to 0..1, as glTF holds a vertex colour, and _SHADE the shade itself, which a',
    'repainted part multiplies its finish by.',
  ),
);

const ModelSchema = pipe(
  strictObject({
    id: pipe(
      Name,
      about("The model's id, unique within its pack; a mob's is `<type>.<seed>` unless its row names its own id."),
    ),
    title: pipe(Name, about('What the model is called wherever it is listed or printed, authored with the model.')),
    kind: pipe(Name, about('What sort of model it is, as the row that produced it names it.')),
    pack: pipe(Name, about('The pack the model is in; its files are logical paths under <pack>/.')),
    path: pipe(Name, about("The model's GLB, logical under its pack.")),
    smooth: optional(SmoothSchema),
    rigged: optional(RiggedSchema),
    category: optional(
      pipe(Name, about("The model's shelf term, defined in models/taxonomy.json, with tags and keywords.")),
    ),
    tags: optional(pipe(Tags, about("The model's facet terms by facet, defined in models/taxonomy.json."))),
    keywords: optional(
      pipe(
        Terms,
        about('Further search words for the model, kebab-case, of which models/taxonomy.json lists the curated ones.'),
      ),
    ),
    nodes: optional(pipe(array(Name), about('The GLB part node names of the resolved assembly.'))),
    building: optional(
      pipe(
        strictObject({ kit: strictObject({ id: Id, revision: Count }), path: Name }),
        about(
          'A locator for the canonical model sidecar (path) and its kit id and revision; coordinates in its building',
          'block are authored placement facts shared by voxel and smooth files, not voxel-derived datums.',
        ),
      ),
    ),
    label: optional(
      pipe(
        LabelSchema,
        about(
          'The text printed on the model and the rectangle it fills, in metres in the GLB frame; consumers draw it,',
          'the GLB has no lettering.',
        ),
      ),
    ),
    wornOn: optional(
      pipe(
        WornOnSchema,
        about(
          'On a worn piece and on a wearable with no worn pieces. A worn piece is seated on every bone that wears its',
          "part by that bone's bind.wears.rest, an offset read as bind.rest is, the mirrored side's with scale [-1, 1,",
          "1]: it is the part's own bind.rest unless the doll's part turns about another joint than the player's, as",
          "the UAL doll's chest and pelvis do. A piece fitted over other clothing, <item>_worn_<layer> such as a vest",
          'over a jacket, sits where its <item>_worn twin does, one layer out.',
        ),
      ),
    ),
    covers: optional(
      pipe(
        CoversSchema,
        about(
          'On a worn shell, what of the doll a consumer stops drawing while it is worn, so skin under the shell never',
          "shows through: the doll part it is drawn on, or regions of that part, each drawn on the doll's copy of the",
          'part as the GLB primitives whose extras.piece names it. The torso is cut into trunk and shoulders and the',
          "foot into ankle and sole; models/dressing.libsonnet, each doll's regions, holds the cut. A consumer hides",
          "what every shell it wears declares, on the copy each shell is fitted to. The names are the player doll's;",
          "on any doll, the bone a shell rides gives in bind.wears.hides what each of those names hides of the bone's",
          "own part (bind.part, in the doll site bind.site): that part's name, for all of it, or the extras.piece of",
          'the primitives to hide, and a name it does not list hides nothing on that doll.',
        ),
      ),
    ),
    soleLift: optional(
      pipe(
        SoleLiftSchema,
        about(
          'On footwear, in metres, how far its sole stands the bare foot above the ground, since the sole lies under',
          'the foot; a consumer stands a figure that much higher, by the largest lift among what it wears.',
        ),
      ),
    ),
    massKg: optional(
      pipe(
        NonNegative,
        about("A model's authored mass, the sum of its parts'. A model whose parts are not all weighed has none."),
      ),
    ),
    volumeM3: optional(
      pipe(
        NonNegative,
        about(
          'The volume of the voxels the model is drawn with, in cubic metres, from which a density follows, left out',
          'by a tool that does not measure it. A model whose parts are not all weighed has none.',
        ),
      ),
    ),
    clips: optional(pipe(Name, about('On a mob, its pose clips file, under its pack.'))),
    body: optional(pipe(Name, about('On a mob, its body file, under its pack.'))),
    genome: optional(
      pipe(
        Name,
        about(
          'On a mob, its genome file, every value the generator drew for it after its row narrowed the template, so',
          "two releases' bodies of one id can be told re-rolled from rebuilt.",
        ),
      ),
    ),
    cut: optional(CutSchema),
    credits: CreditsSchema,
  }),
  check(({ massKg, volumeM3 }) => volumeM3 === undefined || massKg !== undefined, 'a volume comes with a mass'),
);

const BuildingKitEntrySchema = pipe(
  strictObject({ id: Id, revision: Count, pack: Name, path: Name }),
  about(
    'A kit a building module names: its id, revision, pack and path (the kit file, logical under its pack), whose',
    'grid conventions and qualified join profiles the module names; these are geometric assembly semantics, not',
    'navigation or interaction.',
  ),
);

const VehicleSchema = strictObject({
  id: Id,
  title: Name,
  pack: Name,
  path: pipe(
    Name,
    about(
      "The vehicle's placements file, under its pack, which holds its sites, the model id of the part at each site,",
      'its position in the vehicle frame, whether it is a mirrored far-side twin and its finish map from paint area to',
      "finish id, each id a key of finishes; a site whose part holds openings names openings, each opening's id mapped",
      'to the ids of the sites of the closure that shuts it, parts that a consumer drives on one clock, or to null for',
      'a side open by design, as docs/decisions/0028-vehicle-openings.md says; a site whose part holds fillers names',
      "fillers, each filler's id mapped to the id of the site of the tank it fills, or to null for a cap that leads to",
      'no tank here, as docs/decisions/0030-vehicle-fillers.md says.',
    ),
  ),
  tags: optional(pipe(Tags, about("The vehicle's body's tags with its own added."))),
  credits: CreditsSchema,
});

const DollSchema = strictObject({
  id: Id,
  pack: pipe(Name, about("The pack of the doll's models and its rig file.")),
  rig: pipe(
    Name,
    about(
      "The rig file under the pack, whose doll lists where each part stands at rest, its site; a motions entry's rig",
      "is the rig file of the doll its clips pose. A rig bone's node is the joint node a game builds for it and a",
      "clip's quaternion turns: at the bone's head, its rest rotation node.rotation (a quaternion [x, y, z, w] of its",
      "axes in the model's). bind.rest is where the bound part's own model frame sits in that node: a point q of the",
      'part lands at rotation * (scale * q) + translation in the node, scale being [-1, 1, 1] for a mirrored copy, so',
      "a piece drawn in the part's frame is seated on the node by that one offset. bind.box bounds the part at rest in",
      "the model frame, as a bone's head and tail are. A part its doll rests turned off the way its model hangs, the",
      "player's arms swung out from the shoulders clear of the trunk, a T-posed arm or a thumb leaning off its hand,",
      'carries bind.turn, the quaternion its site turns the part by after any mirror; a clip turns each bone from that',
      'turned rest. A part whose box in the model frame is a loose bound on it, one its site turns, carries bind.bound,',
      "its box exact in a frame turned off the model's (box), the quaternion that turns that frame into the model's",
      "(turn) and the point it turns about (about), so a reader of where the part's faces lie, as a hand closing on a",
      "haft, reads them there. The bone's frame is another thing, the joint-limit frame its pose angles are read in,",
      "which a game need not build. eye, where present, is a point (at) in the named bone's node frame where a",
      "first-person camera sits. A clip's held seat is given in its bone's node frame too.",
    ),
  ),
  models: pipe(
    record(Name, Id),
    about(
      "The models of the doll's parts by part: the bust and the limbs hung on each side of it, arm and leg, or on",
      "another limb, as the thumb is on the arm's hand.",
    ),
  ),
});

const MotionEntrySchema = strictObject({
  id: Id,
  pack: Name,
  path: pipe(Name, about('The clips file under the pack.')),
  rig: pipe(
    Name,
    about(
      "The rig file under the pack, which lists the bones its clips' frames turn and the site of each model on them:",
      "the rig file of the doll the clips pose; see a doll's rig.",
    ),
  ),
});

const SoundSchema = strictObject({
  id: Id,
  pack: Name,
  object: pipe(Name, about('The id of the object the sound is of, so a consumer picks it by what lands.')),
  surface: pipe(
    Name,
    about('The id of the surface the sound is of, so a consumer picks it by the surface an object lands on.'),
  ),
  sampleRate: pipe(
    Count,
    about(
      "The sample rate in hertz the row's samples and every variant are baked at, the same for the row's impact synth.",
    ),
  ),
  row: pipe(
    Name,
    about(
      'The sound row as data, under the pack, which the impact synth renders to the same samples at the same',
      'sample rate.',
    ),
  ),
  variants: pipe(
    array(strictObject({ seed: pipe(number(), integer()), path: Name })),
    about('One Ogg Vorbis file per seed under the pack, a take of the row baked at its sample rate.'),
  ),
  credits: CreditsSchema,
});

const FinishMaterialSchema = pipe(
  strictObject({
    name: Name,
    pbrMetallicRoughness: strictObject({
      baseColorFactor: strictTuple([number(), number(), number(), number()]),
      metallicFactor: number(),
      roughnessFactor: number(),
    }),
    alphaMode: optional(literal('BLEND')),
    extensions: optional(
      strictObject({
        KHR_materials_sheen: strictObject({
          sheenColorFactor: strictTuple([number(), number(), number()]),
          sheenRoughnessFactor: number(),
        }),
      }),
    ),
    extras: strictObject({
      materialId: Name,
      colourMultiplier: strictTuple([number(), number(), number()]),
      fabric: optional(FabricSchema),
      surface: optional(
        pipe(
          unknown(),
          about(
            "A shader-drawn surface's look, left open here: its shape is versioned by surfaceContract, not",
            'by formatVersion.',
          ),
        ),
      ),
    }),
  }),
  about(
    "The glTF material a paintable surface in this finish carries, which a consumer selects by each marked material's",
    "own area entry in the copy's finish map, replacing only materials whose areas the map names.",
  ),
);

export const ManifestSchema = pipe(
  strictObject({
    formatVersion: pipe(
      literal(MANIFEST_FORMAT_VERSION),
      about(
        "The version of this manifest's shape, a whole number raised only when that shape changes, as",
        'docs/decisions/0022-surface-shaders.md versions the surface contract. A consumer reads a manifest of the',
        'version it knows and refuses any other.',
      ),
    ),
    packs: pipe(
      record(
        Name,
        strictObject({
          dependsOn: pipe(array(Name), about('The packs a pack refers to, which a consumer loads with it.')),
          files: pipe(array(Name), about('Every produced file of the pack, as a path logical under <pack>/.')),
        }),
      ),
      about('Every pack of the tree by name, with every produced file under it.'),
    ),
    models: pipe(array(ModelSchema), about('Every model the built tree holds, by pack and id.')),
    buildingKits: optional(pipe(array(BuildingKitEntrySchema), about('Each kit a building module references.'))),
    vehicles: pipe(array(VehicleSchema), about("Each vehicle's title, pack and placements file, by id.")),
    dolls: pipe(
      array(DollSchema),
      about('Each doll a figure is built as, by id: the pack of its models, its rig file and the models of its parts.'),
    ),
    motions: pipe(
      array(MotionEntrySchema),
      about(
        'Each set of clips baked for a figure built of several models, by id: its pack, its clips file and its',
        'rig file.',
      ),
    ),
    sounds: pipe(
      array(SoundSchema),
      about(
        'Each sound row, the object and surface it is the sound of, so a consumer picks it by the surface an object',
        'lands on, its row as data, which the impact synth renders to the same samples at the same sample rate, and',
        'one Ogg Vorbis file per seed, a take of it baked at that rate.',
      ),
    ),
    renames: pipe(
      record(Name, Name),
      about(
        'Every model id an earlier release held and this one does not, mapped to the current id that replaces it, so',
        'one lookup moves an id across any number of releases.',
      ),
    ),
    finishes: pipe(
      record(Name, FinishMaterialSchema),
      about(
        'Every finish a site may name, by id, as the glTF material a paintable surface in that finish carries; a',
        "vehicle site's finish map names them.",
      ),
    ),
    surfaceContract: pipe(
      Count,
      about(
        "The version of the shader surfaces (tools/packages/surfaces) that every GLB material's extras.surface is",
        'written for, so a game whose shaders read another version knows the looks may not fit them.',
      ),
    ),
  }),
  about(
    "Every model the built tree holds, every vehicle's placements and every produced file under its pack, written by",
    'tools/build.mjs; paths are logical under <pack>/.',
  ),
);

/** A manifest as the build writes it and a consumer reads it. */
export type Manifest = DeepReadonly<InferOutput<typeof ManifestSchema>>;
