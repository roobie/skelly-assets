// Bakes the sound rows of models/sounds/, which the stage list (tools/stages.mjs, `sounds`) walks with the rest of the
// build: each row is written under its pack as the row itself, as data, and one Ogg Vorbis file per seed
// (tools/layout.mjs, readSoundRows). The manifest names them (tools/manifest.mjs, soundManifest).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { outputPath, SOUNDS } from './layout.mjs';
import { encodeOgg } from './ogg.mjs';
import { installJsonnetSources } from './sources.mjs';

/** @import { SoundRow } from './layout.mjs' */

// Every baked file's rate, which a render of the row and seed needs to give the file's samples again. 48 kHz is the
// rate browsers and game engines commonly mix at, so a player seldom resamples.
export const SOUND_SAMPLE_RATE = 48000;
// Vorbis quality: enough that a contact click, a few milliseconds of broadband noise, keeps its edge.
const QUALITY = 6;

/**
 * @param {string} out
 * @param {string} pack
 * @param {string} path
 * @param {string | Uint8Array} bytes
 */
const writeOut = (out, pack, path, bytes) => {
  const file = join(out, outputPath(pack, path));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
};

// Bakes the rows into out; returns the files written as <pack>/<logical path>.
/**
 * @param {string} out
 * @param {readonly SoundRow[]} rows
 */
export async function bakeSounds(out, rows) {
  await installJsonnetSources();
  const { impactPacks } = await import('./packages/impact-synth/src/rows.ts');
  const { renderImpact } = await import('./packages/impact-synth/src/synth.ts');
  /** @type {string[]} */
  const files = [];
  for (const { id, pack, data, variants } of rows) {
    const row = impactPacks[pack]?.[id];
    if (row === undefined) throw new Error(`${SOUNDS}: ${pack} holds no impact row ${id}`);
    writeOut(out, pack, data, `${JSON.stringify(row, null, 2)}\n`);
    files.push(outputPath(pack, data));
    for (const { seed, path } of variants) {
      writeOut(
        out,
        pack,
        path,
        await encodeOgg(renderImpact(row, seed, SOUND_SAMPLE_RATE), {
          sampleRate: SOUND_SAMPLE_RATE,
          quality: QUALITY,
        }),
      );
      files.push(outputPath(pack, path));
    }
  }
  return files;
}
