import type { Vec3 } from '@skelly/construct/foundation/math.ts';

// What the browser scripts inject into the viewer's main module (page.route) to read state it keeps in closures. The
// package's tsconfig makes these globals visible to src/ as well, which is harmless: each admits undefined, so nothing
// in the viewer can read one as set, and a declaration scoped to the scripts alone would need a project of their own.
declare global {
  /** The loose and fired shotshell hulls, null when the viewer shows no ammunition. */
  var shotshellWitness: { loaded: string[]; fired: string[]; inScene: boolean } | null | undefined;
  /** Where each pump part's first mesh sits: the translation column of its matrix, by part id. */
  var pumpWitness: Record<string, Vec3> | undefined;
  /** The hand timeline sampled at each leg's middle, and how far each coupled part travels with the owner stroke. */
  var pumpCycleWitness:
    | {
        samples: { milliseconds: number; fraction: number }[];
        parts: Record<string, { id: string; travel: Vec3 }>;
      }
    | null
    | undefined;
}
