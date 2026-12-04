// @ts-check
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readReview } from '../galleryReview.mjs';

/**
 * Runs `check` over a sheet directory holding the review `written` of vehicle `kettle`.
 * @param {string} written
 * @param {(sheetDir: string) => void} check
 */
const withReview = (written, check) => {
  const sheetDir = mkdtempSync(join(tmpdir(), 'gallery-review-'));
  try {
    mkdirSync(join(sheetDir, 'reviews'));
    writeFileSync(join(sheetDir, 'reviews', 'kettle.json'), written);
    check(sheetDir);
  } finally {
    rmSync(sheetDir, { recursive: true });
  }
};

test('a review lists its faults and the family the vehicle is grouped under', () => {
  withReview('{"family":"Cars","faults":["wheel floats"]}', (sheetDir) => {
    assert.deepEqual(readReview(sheetDir, 'kettle'), {
      review: { family: 'Cars', faults: ['wheel floats'] },
      reviewStale: false,
    });
  });
});

test('a vehicle with no review file has none', () => {
  withReview('{"faults":[]}', (sheetDir) => {
    assert.deepEqual(readReview(sheetDir, 'teapot'), {});
  });
});

test('a review whose family is no text is refused, naming its file', () => {
  withReview('{"family":7,"faults":[]}', (sheetDir) => {
    assert.throws(() => readReview(sheetDir, 'kettle'), {
      message: `${join(sheetDir, 'reviews', 'kettle.json')} names a family that is no text`,
    });
  });
});

test('a review with no faults list is refused, naming its file', () => {
  withReview('{"family":"Cars"}', (sheetDir) => {
    assert.throws(() => readReview(sheetDir, 'kettle'), {
      message: `${join(sheetDir, 'reviews', 'kettle.json')} has no faults list`,
    });
  });
});
