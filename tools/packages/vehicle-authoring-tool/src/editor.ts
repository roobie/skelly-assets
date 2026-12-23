import { Id, Name, vehicleBlueprintSchema } from '@skelly/thing-core/schema';
import { integer, minValue, number, pipe, safeParse } from 'valibot';
import {
  blueprintRow,
  exportVehicleBlueprint,
  type VehicleBlueprintExport,
  type VehicleBlueprintInput,
  type VehicleFittingExport,
} from './export.ts';

export type Fitting = VehicleFittingExport;
export type Vec3 = Fitting['at'];

/** Which side's fitting a reference to a replaced fitting moves to. */
type Side = 'near' | 'far' | 'both';

/** What a pair does with one reference of the original: kept on both twins, or the far twin rests on another id. */
type PairSupport = { readonly kind: 'shared' } | { readonly kind: 'paired'; readonly far: string };

export interface PairChoices {
  readonly base: string;
  /** One entry for each id in the original's `supportedBy`. */
  readonly supports: Readonly<Record<string, PairSupport>>;
  /** One entry for each other fitting that rests on the original. */
  readonly outside: Readonly<Record<string, Side>>;
}

const indexOf = (blueprint: VehicleBlueprintInput, id: string): number => {
  const index = blueprint.fittings.findIndex((fitting) => fitting.id === id);
  if (index < 0) {
    throw new Error(`No fitting "${id}"`);
  }
  return index;
};

const withFittings = (blueprint: VehicleBlueprintInput, fittings: readonly Fitting[]): VehicleBlueprintInput => ({
  ...blueprint,
  fittings,
});

const replaceOne = (blueprint: VehicleBlueprintInput, id: string, next: (fitting: Fitting) => Fitting) => {
  const index = indexOf(blueprint, id);
  return withFittings(
    blueprint,
    blueprint.fittings.map((fitting, i) => (i === index ? next(fitting) : fitting)),
  );
};

export const addFitting = (
  blueprint: VehicleBlueprintInput,
  { id, part, at = [0, 0, 0] }: { id: string; part: string; at?: Vec3 },
): VehicleBlueprintInput => {
  if (id === '' || part === '') {
    throw new Error('A fitting needs an id and a part');
  }
  if (blueprint.fittings.some((fitting) => fitting.id === id)) {
    throw new Error(`Fitting "${id}" already exists`);
  }
  return withFittings(blueprint, [...blueprint.fittings, { id, part, at, supportedBy: [] }]);
};

/** Others may still rest on it; the consumer checks support references at admission. */
export const removeFitting = (blueprint: VehicleBlueprintInput, id: string): VehicleBlueprintInput => {
  indexOf(blueprint, id);
  return withFittings(
    blueprint,
    blueprint.fittings.filter((fitting) => fitting.id !== id),
  );
};

export const setAt = (blueprint: VehicleBlueprintInput, id: string, at: Vec3): VehicleBlueprintInput =>
  replaceOne(blueprint, id, (fitting) => ({ ...fitting, at }));

/** Sets or clears `mirror` on this one record; `at` stays, and so does every other fitting. */
export const toggleMirror = (blueprint: VehicleBlueprintInput, id: string): VehicleBlueprintInput =>
  replaceOne(blueprint, id, ({ mirror, ...fitting }) => (mirror ? fitting : { ...fitting, mirror: true }));

export const setSupportedBy = (
  blueprint: VehicleBlueprintInput,
  id: string,
  supportedBy: readonly string[],
): VehicleBlueprintInput => replaceOne(blueprint, id, (fitting) => ({ ...fitting, supportedBy }));

/** `undefined` clears the key. */
export const setCargo = (
  blueprint: VehicleBlueprintInput,
  id: string,
  cargo: Fitting['cargo'],
): VehicleBlueprintInput =>
  replaceOne(blueprint, id, ({ cargo: _old, ...fitting }) => (cargo === undefined ? fitting : { ...fitting, cargo }));

/**
 * `undefined` clears the key. A load-out names slots of the fitting's part and item parts, never fittings, so renaming,
 * mirroring or moving a fitting leaves it as it is.
 */
export const setStowed = (
  blueprint: VehicleBlueprintInput,
  id: string,
  stowed: Fitting['stowed'],
): VehicleBlueprintInput =>
  replaceOne(blueprint, id, ({ stowed: _old, ...fitting }) =>
    stowed === undefined ? fitting : { ...fitting, stowed },
  );

export const renameFitting = (blueprint: VehicleBlueprintInput, id: string, to: string): VehicleBlueprintInput => {
  indexOf(blueprint, id);
  if (to === '') {
    throw new Error('A fitting needs an id');
  }
  if (to !== id && blueprint.fittings.some((fitting) => fitting.id === to)) {
    throw new Error(`Fitting "${to}" already exists`);
  }
  const rename = (name: string) => (name === id ? to : name);
  return withFittings(
    blueprint,
    blueprint.fittings.map(({ openings, fillers, ...fitting }) => ({
      ...fitting,
      id: rename(fitting.id),
      supportedBy: fitting.supportedBy.map(rename),
      ...(openings && {
        openings: Object.fromEntries(
          Object.entries(openings).map(([port, closure]) => [port, closure?.map(rename) ?? null]),
        ),
      }),
      ...(fillers && {
        fillers: Object.fromEntries(
          Object.entries(fillers).map(([port, tank]) => [port, tank === null ? null : rename(tank)]),
        ),
      }),
    })),
  );
};

const closes = (openings: Fitting['openings'], id: string): boolean =>
  Object.values(openings ?? {}).some((closure) => closure?.includes(id));

/**
 * Replaces one unmirrored fitting with `<base>_near` and `<base>_far`, as `models/vehicles/site.libsonnet`, `pair` does.
 * Every choice is the author's: nothing is inferred from names, and a missing choice refuses the operation.
 */
export const createMirroredPair = (
  blueprint: VehicleBlueprintInput,
  id: string,
  { base, supports, outside }: PairChoices,
): VehicleBlueprintInput => {
  const original = blueprint.fittings[indexOf(blueprint, id)]!;
  if (original.mirror) {
    throw new Error(`Fitting "${id}" is mirrored; clear its mirror first`);
  }
  if (original.stowed) {
    // Both twins would carry the same real kit, or one would, and nothing here says which. The
    // placements' own `pair` does give both twins the same load-out, on purpose: that is authored
    // content, not a split made by this tool, so the two do not conflict.
    throw new Error(
      `Fitting "${id}" carries a load-out; remove its "stowed" map in the saved JSON, reopen, pair, then stow each twin`,
    );
  }
  if (original.openings || blueprint.fittings.some(({ openings }) => closes(openings, id))) {
    // A port and a closure each belong to one side, and nothing here says which twin takes them.
    throw new Error(
      `Fitting "${id}" frames or shuts a doorway; remove that "openings" map in the saved JSON, reopen, pair, then bind each twin`,
    );
  }
  if (original.fillers || blueprint.fittings.some(({ fillers }) => Object.values(fillers ?? {}).includes(id))) {
    // As with a doorway, nothing here says which twin takes the cap or the tank.
    throw new Error(
      `Fitting "${id}" draws or takes a filler; remove that "fillers" map in the saved JSON, reopen, pair, then bind each twin`,
    );
  }
  const [nearId, farId] = [`${base}_near`, `${base}_far`];
  if (base === '' || blueprint.fittings.some((fitting) => fitting.id !== id && [nearId, farId].includes(fitting.id))) {
    throw new Error(`A pair named "${base}" needs a base whose twin ids are free`);
  }
  for (const support of original.supportedBy) {
    const choice = supports[support];
    if (!choice || (choice.kind === 'paired' && choice.far === '')) {
      throw new Error(`Choose shared or paired for "${support}"`);
    }
  }
  const resting = blueprint.fittings.filter((fitting) => fitting.id !== id && fitting.supportedBy.includes(id));
  for (const { id: other } of resting) {
    if (!outside[other]) {
      throw new Error(`Choose a side for "${other}", which rests on "${id}"`);
    }
  }

  const side = (which: 'near' | 'far'): Fitting => ({
    ...original,
    id: which === 'near' ? nearId : farId,
    // `0 - z`, not `-z`: a centred twin stays 0, because -0 doesn't survive a JSON round trip.
    at: which === 'near' ? original.at : [original.at[0], original.at[1], 0 - original.at[2]],
    supportedBy: original.supportedBy.map((support) => {
      const choice = supports[support]!;
      return which === 'far' && choice.kind === 'paired' ? choice.far : support;
    }),
    ...(which === 'far' ? { mirror: true as const } : {}),
  });

  const twins = [side('near'), side('far')];
  const retarget = (fitting: Fitting): Fitting => {
    const choice = outside[fitting.id];
    if (!(choice && fitting.supportedBy.includes(id))) {
      return fitting;
    }
    const to = { near: [nearId], far: [farId], both: [nearId, farId] }[choice];
    return { ...fitting, supportedBy: fitting.supportedBy.flatMap((support) => (support === id ? to : [support])) };
  };
  return withFittings(
    blueprint,
    blueprint.fittings.flatMap((fitting) => (fitting.id === id ? twins : [retarget(fitting)])),
  );
};

/** What the pair dialog's controls hold; an empty `kind` or `side` is a control the author has not touched. */
export interface PairForm {
  readonly base: string;
  readonly supports: readonly { readonly support: string; readonly kind: string; readonly far: string }[];
  readonly outside: readonly { readonly id: string; readonly side: string }[];
}

const SIDES: readonly string[] = ['near', 'far', 'both'];

/** Maps the dialog to choices, refusing any control left unset: nothing here is defaulted. */
export const pairChoicesFromForm = ({ base, supports, outside }: PairForm): PairChoices => {
  const choices: [string, PairSupport][] = supports.map(({ support, kind, far }) => {
    if (kind === 'shared') {
      return [support, { kind: 'shared' }];
    }
    if (kind === 'paired' && far.trim() !== '') {
      return [support, { kind: 'paired', far: far.trim() }];
    }
    throw new Error(
      kind === 'paired' ? `Name the far twin's support for "${support}"` : `Choose shared or paired for "${support}"`,
    );
  });
  const sides: [string, Side][] = outside.map(({ id, side }) => {
    if (!SIDES.includes(side)) {
      throw new Error(`Choose a side for "${id}"`);
    }
    return [id, side as Side];
  });
  return { base, supports: Object.fromEntries(choices), outside: Object.fromEntries(sides) };
};

/** The form Save downloads for the author to hand-merge into the Jsonnet source. */
export const saveBlueprint = (blueprint: VehicleBlueprintInput): string => JSON.stringify(blueprint, null, 2);

export const loadSavedBlueprint = (text: string): VehicleBlueprintInput => JSON.parse(text) as VehicleBlueprintInput;

const schema = vehicleBlueprintSchema({
  id: Id,
  name: Name,
  cells: pipe(number(), integer(), minValue(1, 'must be at least 1')),
});

/** Schema issues only; part metadata and placement belong to consumer admission. */
export const blueprintIssues = (blueprint: VehicleBlueprintInput): string[] => {
  const result = safeParse(schema, blueprintRow(blueprint));
  return (
    result.issues?.map(({ path, message }) => `${path?.map(({ key }) => String(key)).join('.') ?? ''}: ${message}`) ??
    []
  );
};

/** Export is refused while the blueprint has schema issues. */
export const checkedExport = (blueprint: VehicleBlueprintInput): VehicleBlueprintExport => {
  const issues = blueprintIssues(blueprint);
  if (issues.length > 0) {
    throw new Error(`Export refused:\n${issues.join('\n')}`);
  }
  return exportVehicleBlueprint(blueprint);
};
