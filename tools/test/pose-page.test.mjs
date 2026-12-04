// @ts-check
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** @param {string} file */
const site = (file) => readFileSync(new URL(`../../site/${file}`, import.meta.url), 'utf8');
// The tag each lookup helper of the page asks for; `$` takes any element.
/** @type {ReadonlyMap<string, string>} */
const TAGS = new Map([
  ['input', 'input'],
  ['select', 'select'],
  ['button', 'button'],
]);

test('the posing page looks every control up as the kind of element its markup makes it', () => {
  const tagOf = new Map(
    [...site('pose.html').matchAll(/<(\w+)\s[^>]*\bid="([^"]+)"/g)].map(([, tag, id]) => [id, tag]),
  );
  const lookups = [...site('pose.mjs').matchAll(/(?<![\w.])(input|select|button|\$)\('([\w-]+)'\)/g)];
  assert.ok(lookups.length > 40, 'the page looks its controls up by their ids');
  for (const [, kind, id] of lookups) {
    assert.ok(kind !== undefined && id !== undefined, 'a lookup names its helper and its id');
    assert.ok(tagOf.has(id), `pose.mjs looks up #${id}, which pose.html does not hold`);
    const tag = TAGS.get(kind);
    if (tag !== undefined) assert.equal(tagOf.get(id), tag, `pose.mjs looks #${id} up as a ${kind}`);
  }
});
