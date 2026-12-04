// Feasibility checks stay separate from simulation so invalid geometry can be reported before use.

import { MAIN_AXIS, TOLERANCE } from '../foundation/conventions.ts';
import type { Issue } from '../foundation/issue.ts';
import {
  angleBetween,
  applyDir,
  applyPoint,
  cross,
  length,
  sub,
  type Transform,
  type Vec3,
} from '../foundation/math.ts';
import {
  boundsForWorldSolid,
  distanceWorld,
  lowerBoundDistanceWorld,
  penetrationWorld,
  type WorldBounds,
  type WorldSolid,
  worldBox,
  worldSolid,
} from '../shapes/geometry.ts';
import { connectionMismatch } from './resolve.ts';
import type { KeepOut, PartDef, PortDef, Resolved, Rule } from './schema.ts';

const TRAILING_ZEROS = /\.?0+$/;
const fmt = (n: number): string => n.toFixed(2).replace(TRAILING_ZEROS, '');
const qualified = (part: string, port: string): string => `${part}.${port}`;
const label = (r: Resolved, part: string): string => {
  const family = r.defs.get(part)?.family;
  return family === part ? part : `${part} (${family})`;
};

/**
 * Why two ports cannot meet, named `names` in the messages: their mount types, genders, sizes, size classes and
 * standards must agree. Empty when they can.
 */
export const portMismatches = (a: PortDef, b: PortDef, [nameA, nameB]: readonly [string, string]): string[] => {
  const mismatches: string[] = [];
  if (a.mount !== b.mount) {
    mismatches.push(`${nameA} is a ${a.mount} mount but ${nameB} is a ${b.mount} mount.`);
  } else if (a.gender === b.gender) {
    mismatches.push(`${nameA} and ${nameB} are both ${a.gender} ${a.mount} mounts.`);
  }
  if (a.size !== undefined && b.size !== undefined && a.size !== b.size) {
    mismatches.push(`Size mismatch: ${nameA} is size ${a.size} but ${nameB} is size ${b.size}.`);
  }
  if (
    a.sizeClasses !== undefined &&
    b.sizeClasses !== undefined &&
    !a.sizeClasses.some((sizeClass) => b.sizeClasses!.includes(sizeClass))
  ) {
    mismatches.push(
      `Size class mismatch: ${nameA} is ${a.sizeClasses.join(' or ')} but ${nameB} is ${b.sizeClasses.join(' or ')}.`,
    );
  }
  if (a.standard !== b.standard) {
    mismatches.push(
      `Standard mismatch: ${nameA} is ${a.standard ?? 'unstated'} but ${nameB} is ${b.standard ?? 'unstated'}.`,
    );
  }
  return mismatches;
};

/** Each connection's ports can meet (see `portMismatches`); each port (or slot) is used at most once. */
export const portCompat: Rule = {
  id: 'port-compat',
  title: 'Ports are compatible',
  check(r) {
    const issues: Issue[] = [];
    const used = new Map<string, number>();
    for (const rc of r.connections) {
      const { from, to } = rc;
      const ports = [rc.conn.from, rc.conn.to];
      const parts = [from.part, to.part];
      for (const message of portMismatches(from.port, to.port, [rc.conn.from, rc.conn.to])) {
        issues.push({ rule: 'port-compat', message, parts, ports });
      }
      const keys = [rc.conn.slot === undefined ? rc.conn.from : `${rc.conn.from}[${rc.conn.slot}]`, rc.conn.to];
      for (const key of keys) {
        const prev = used.get(key);
        if (prev === undefined) {
          used.set(key, rc.index);
        } else {
          issues.push({
            rule: 'port-compat',
            message: `${key} is used by both connection #${prev} and #${rc.index}.`,
            parts,
            ports,
          });
        }
      }
    }
    return issues;
  },
};

/** Axes the domain cares about line up with the main axis. */
const axisAlignment: Rule = {
  id: 'axis-alignment',
  title: 'Axes line up with the main axis',
  check(r) {
    const issues: Issue[] = [];
    for (const [part, t] of r.placed) {
      for (const axis of r.defs.get(part)!.axes) {
        const rule = r.domain.axisRules.find((a) => a.kind === axis.kind);
        if (!rule) {
          continue;
        }
        const dir = applyDir(t, axis.dir);
        const angle = angleBetween(dir, MAIN_AXIS.dir);
        if (angle > TOLERANCE.angle) {
          issues.push({
            rule: 'axis-alignment',
            message: `The ${axis.kind} axis of ${label(r, part)} is ${fmt(angle)}° off the main axis.`,
            parts: [part],
          });
          continue;
        }
        if (rule.mode === 'collinear') {
          const offset = length(cross(sub(applyPoint(t, axis.origin), MAIN_AXIS.origin), MAIN_AXIS.dir));
          if (offset > TOLERANCE.position) {
            issues.push({
              rule: 'axis-alignment',
              message: `The ${axis.kind} axis of ${label(r, part)} is ${fmt(offset)}u off the main axis.`,
              parts: [part],
            });
          }
        }
      }
    }
    return issues;
  },
};

const connectionAllowances = (r: Resolved): Map<string, number> => {
  const allowances = new Map<string, number>();
  for (const rc of r.connections) {
    const pair = [rc.from.part, rc.to.part].sort().join('|');
    const allowance = r.domain.mountAllowances?.[rc.from.port.mount] ?? TOLERANCE.interface;
    allowances.set(pair, Math.max(allowances.get(pair) ?? 0, allowance));
  }
  return allowances;
};

/** Transform every placed solid once per rule check; immutable resolved transforms share geometry across probes. */
const placedSolidCache = new WeakMap<object, { readonly definition: PartDef; readonly solids: WorldSolid[] }>();
const placedSolids = (r: Resolved, partIds?: readonly string[]): Map<string, WorldSolid[]> => {
  const placed = new Map<string, WorldSolid[]>();
  const entries =
    partIds === undefined
      ? [...r.placed]
      : partIds.flatMap((part) => {
          const transform = r.placed.get(part);
          return transform ? [[part, transform] as const] : [];
        });
  for (const [part, transform] of entries) {
    const definition = r.defs.get(part)!;
    let cached = placedSolidCache.get(transform);
    if (!cached || cached.definition !== definition) {
      cached = { definition, solids: definition.solids.map((solid) => worldSolid(transform, solid)) };
      placedSolidCache.set(transform, cached);
    }
    placed.set(part, cached.solids);
  }
  return placed;
};

/** Worst penetration between any solid of two parts. */
const worstPenetration = (a: readonly WorldSolid[], b: readonly WorldSolid[], cutoff: number): number => {
  let worst = Number.NEGATIVE_INFINITY;
  for (const sa of a) {
    for (const sb of b) {
      if (lowerBoundDistanceWorld(sa, sb) > cutoff) {
        continue;
      }
      worst = Math.max(worst, penetrationWorld(sa, sb));
    }
  }
  return worst;
};

const checkSolidOverlap = (r: Resolved, focusParts?: readonly string[]): Issue[] => {
  const issues: Issue[] = [];
  const allowances = connectionAllowances(r);
  const solids = placedSolids(r, focusParts?.length === 2 ? focusParts : undefined);
  const ids = [...solids.keys()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i]!;
      const b = ids[j]!;
      if (focusParts && !focusParts.every((part) => a === part || b === part)) {
        continue;
      }
      const allowed = allowances.get([a, b].sort().join('|')) ?? TOLERANCE.contact;
      const depth = worstPenetration(solids.get(a)!, solids.get(b)!, allowed + TOLERANCE.contact);
      if (depth > allowed + TOLERANCE.contact) {
        issues.push({
          rule: 'solid-overlap',
          message: `${label(r, a)} and ${label(r, b)} overlap by ${fmt(depth)}u (allowed: ${fmt(allowed)}u).`,
          parts: [a, b],
        });
      }
    }
  }
  return issues;
};

/** No two parts interpenetrate. Directly connected parts may nest a little. */
export const solidOverlap: Rule = {
  id: 'solid-overlap',
  title: 'Solids do not overlap',
  check: (r) => checkSolidOverlap(r),
};

/** Existing solid-overlap rule restricted to interactions involving one newly placed part. */
export const solidOverlapForPart = (r: Resolved, part: string): Issue[] => checkSolidOverlap(r, [part]);

/** Existing solid-overlap rule restricted to the interaction between two newly placed parts. */
export const solidOverlapBetweenParts = (r: Resolved, first: string, second: string): Issue[] =>
  checkSolidOverlap(r, [first, second]);

const checkConnectionContact = (r: Resolved, focusPart?: string): Issue[] => {
  const issues: Issue[] = [];
  const solids = placedSolids(r);
  // One grid step is the most two connected solids may be apart.
  const maxGap = r.domain.units.grid;
  for (const rc of r.connections) {
    if (focusPart !== undefined && rc.from.part !== focusPart && rc.to.part !== focusPart) {
      continue;
    }
    const a = solids.get(rc.from.part);
    const b = solids.get(rc.to.part);
    if (!(a && b)) {
      continue;
    }
    const candidates = a
      .flatMap((sa) => b.map((sb) => ({ a: sa, b: sb, lowerBound: lowerBoundDistanceWorld(sa, sb) })))
      .sort((left, right) => left.lowerBound - right.lowerBound);
    let gap = Number.POSITIVE_INFINITY;
    for (const pair of candidates) {
      if (pair.lowerBound > gap) {
        break;
      }
      gap = Math.min(gap, distanceWorld(pair.a, pair.b));
      if (gap <= maxGap) {
        break;
      }
    }
    if (gap > maxGap) {
      issues.push({
        rule: 'connection-contact',
        message: `${rc.conn.from} and ${rc.conn.to} have a ${fmt(gap)}u gap between their solids (maximum: ${fmt(maxGap)}u).`,
        parts: [rc.from.part, rc.to.part],
        ports: [rc.conn.from, rc.conn.to],
      });
    }
  }
  return issues;
};

/** Solids on the two parts of every connection touch or lie within tolerance. */
export const connectionContact: Rule = {
  id: 'connection-contact',
  title: 'Connected parts touch',
  check: (r) => checkConnectionContact(r),
};

/** Existing connection-contact rule restricted to the connections of one newly placed part. */
export const connectionContactForPart = (r: Resolved, part: string): Issue[] => checkConnectionContact(r, part);

const keepOutAllowedParts = (r: Resolved, owner: string, allowPort?: string): ReadonlySet<string> => {
  const allowed = new Set([owner]);
  if (allowPort) {
    for (const rc of r.connections) {
      if (rc.from.part === owner && rc.from.port.id === allowPort) {
        allowed.add(rc.to.part);
      }
      if (rc.to.part === owner && rc.to.port.id === allowPort) {
        allowed.add(rc.from.part);
      }
    }
  }
  return allowed;
};

const keepOutOtherParts = (r: Resolved, owner: string, focusPart?: string): Iterable<string> => {
  if (focusPart === undefined) {
    return r.placed.keys();
  }
  if (owner === focusPart) {
    return [...r.placed.keys()].filter((part) => part !== focusPart);
  }
  return [focusPart];
};

const keepOutIssue = ({
  r,
  solids,
  owner,
  ko,
  koShape,
  other,
  allowed,
}: {
  readonly r: Resolved;
  readonly solids: ReturnType<typeof placedSolids>;
  readonly owner: string;
  readonly ko: KeepOut;
  readonly koShape: WorldSolid;
  readonly other: string;
  readonly allowed: ReadonlySet<string>;
}): Issue | undefined => {
  if (allowed.has(other) || ko.allowFamilies?.includes(r.defs.get(other)!.family)) {
    return undefined;
  }
  let worst = Number.NEGATIVE_INFINITY;
  const sources = r.defs.get(other)!.solids;
  for (const [index, solid] of solids.get(other)!.entries()) {
    const slot = sources[index]?.slot;
    if (slot !== undefined && ko.allowSlots?.includes(slot)) {
      continue;
    }
    if (lowerBoundDistanceWorld(koShape, solid) <= TOLERANCE.contact) {
      worst = Math.max(worst, penetrationWorld(koShape, solid));
    }
  }
  if (worst <= TOLERANCE.contact) {
    return undefined;
  }
  return {
    rule: 'keep-out',
    message: `${label(r, other)} intrudes ${fmt(worst)}u into the ${ko.kind} volume of ${label(r, owner)}.`,
    parts: [other, owner],
    keepOut: { part: owner, id: ko.id },
  };
};

const keepOutShape = (ownerT: Transform, ko: KeepOut): WorldSolid =>
  ko.profile && ko.z
    ? worldSolid(ownerT, {
        id: ko.id,
        kind: 'extruded-polygon',
        profile: ko.profile,
        z: ko.z,
        ...(ko.axis ? { axis: ko.axis } : {}),
      })
    : worldBox(ownerT, ko.box);

/**
 * The box a placed part's solids and keep-outs fill, grown by the contact tolerance. The solid-overlap and keep-out
 * rules judge two parts not connected to each other only where their solids come within twice that tolerance, so
 * two parts whose reaches do not meet pass both rules between them, and a caller weighing many pairs can skip them.
 */
export const partReach = (r: Resolved, part: string): WorldBounds | undefined => {
  const transform = r.placed.get(part);
  if (!transform) {
    return undefined;
  }
  const shapes = [
    ...placedSolids(r, [part]).get(part)!,
    ...r.defs.get(part)!.keepOuts.map((ko) => keepOutShape(transform, ko)),
  ];
  if (shapes.length === 0) {
    return undefined;
  }
  const bounds = shapes.map(boundsForWorldSolid);
  const extent = (side: 0 | 1, pick: (...values: number[]) => number, grow: number): Vec3 =>
    ([0, 1, 2] as const).map((axis) => pick(...bounds.map((b) => b[side][axis])) + grow) as unknown as Vec3;
  return [extent(0, Math.min, -TOLERANCE.contact), extent(1, Math.max, TOLERANCE.contact)];
};

/** Whether two reaches share any point. */
export const reachesMeet = (a: WorldBounds, b: WorldBounds): boolean =>
  ([0, 1, 2] as const).every((axis) => a[0][axis] <= b[1][axis] && b[0][axis] <= a[1][axis]);

const keepOutIssuesForOwner = ({
  r,
  solids,
  owner,
  ownerT,
  focusPart,
}: {
  readonly r: Resolved;
  readonly solids: ReturnType<typeof placedSolids>;
  readonly owner: string;
  readonly ownerT: Transform;
  readonly focusPart?: string;
}): Issue[] => {
  const issues: Issue[] = [];
  for (const ko of r.defs.get(owner)!.keepOuts) {
    const koShape = keepOutShape(ownerT, ko);
    const allowed = keepOutAllowedParts(r, owner, ko.allowPort);
    for (const other of keepOutOtherParts(r, owner, focusPart)) {
      const issue = keepOutIssue({ r, solids, owner, ko, koShape, other, allowed });
      if (issue) {
        issues.push(issue);
      }
    }
  }
  return issues;
};

/** No part occupies another part's keep-out volume. */
const checkKeepOut = (r: Resolved, focusPart?: string): Issue[] => {
  const solids = placedSolids(r);
  return [...r.placed].flatMap(([owner, ownerT]) =>
    keepOutIssuesForOwner({ r, solids, owner, ownerT, ...(focusPart === undefined ? {} : { focusPart }) }),
  );
};

/** Existing keep-out rule restricted to interactions involving one newly placed part. */
export const keepOutForPart = (r: Resolved, part: string): Issue[] => checkKeepOut(r, part);

/** The keep-outs of every other part that `part` occupies where it stands: its own keep-outs are none of its business. */
export const keepOutsMetBy = (r: Resolved, part: string): Issue[] => {
  const solids = placedSolids(r, [part]);
  return [...r.placed]
    .filter(([owner]) => owner !== part)
    .flatMap(([owner, ownerT]) => keepOutIssuesForOwner({ r, solids, owner, ownerT, focusPart: part }));
};

/** Existing keep-out rule restricted to the interaction between two newly placed parts. */
export const keepOutBetweenParts = (r: Resolved, first: string, second: string): Issue[] => {
  const solids = placedSolids(r, [first, second]);
  const firstT = r.placed.get(first);
  const secondT = r.placed.get(second);
  return [
    ...(firstT ? keepOutIssuesForOwner({ r, solids, owner: first, ownerT: firstT, focusPart: second }) : []),
    ...(secondT ? keepOutIssuesForOwner({ r, solids, owner: second, ownerT: secondT, focusPart: first }) : []),
  ];
};

export const keepOut: Rule = {
  id: 'keep-out',
  title: 'Keep-out volumes are empty',
  check: (r) => checkKeepOut(r),
};

/** Every required port has something attached. */
const requiredPorts: Rule = {
  id: 'required-ports',
  title: 'Required ports are filled',
  check(r) {
    const issues: Issue[] = [];
    const filled = new Set<string>();
    for (const rc of r.connections) {
      filled.add(qualified(rc.from.part, rc.from.port.id));
      filled.add(qualified(rc.to.part, rc.to.port.id));
    }
    for (const [part, def] of r.defs) {
      for (const port of def.ports) {
        const q = qualified(part, port.id);
        if (port.required && !filled.has(q)) {
          issues.push({
            rule: 'required-ports',
            message: `${q} (${port.mount} mount on ${def.family}) is required but empty.`,
            parts: [part],
            ports: [q],
          });
        }
      }
    }
    return issues;
  },
};

/** Connections that close a loop actually meet. */
const loopClosure: Rule = {
  id: 'loop-closure',
  title: 'Loops close',
  check(r) {
    const issues: Issue[] = [];
    for (const rc of r.connections) {
      if (rc.role !== 'loop') {
        continue;
      }
      const m = connectionMismatch(rc, r.placed)!;
      if (m.distance > TOLERANCE.position || m.angle > TOLERANCE.angle) {
        issues.push({
          rule: 'loop-closure',
          message: `Loop doesn't close: ${rc.conn.from} and ${rc.conn.to} are ${fmt(m.distance)}u and ${fmt(m.angle)}° apart.`,
          parts: [rc.from.part, rc.to.part],
          ports: [rc.conn.from, rc.conn.to],
        });
      }
    }
    return issues;
  },
};

export const CORE_RULES: readonly Rule[] = [
  portCompat,
  axisAlignment,
  solidOverlap,
  connectionContact,
  keepOut,
  requiredPorts,
  loopClosure,
];
