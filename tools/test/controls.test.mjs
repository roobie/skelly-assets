// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { control } from '../../site/controls.mjs';

class Field {}
class Button {}

/** @type {Record<string, unknown>} */
const elements = { name: new Field(), go: new Button(), plain: { tagName: 'DIV' } };
const doc = { getElementById: (/** @type {string} */ id) => (Object.hasOwn(elements, id) ? elements[id] : null) };

test('an element is read as the kind its tag makes it', () => {
  assert.equal(control(doc, 'pose', 'name', Field), elements.name, 'the field is the element with that id');
});

test('an element of another kind is refused, naming the page and the id', () => {
  assert.throws(
    () => control(doc, 'pose', 'go', Field),
    /^Error: pose page: #go is no Field$/,
    'a button is no Field, and the refusal names the page and the id',
  );
  assert.throws(
    () => control(doc, 'showcase', 'plain', Button),
    /^Error: showcase page: #plain is no Button$/,
    'a node of no class is no Button',
  );
});

test('an id the markup lacks is refused, naming the page and the id', () => {
  assert.throws(
    () => control(doc, 'showcase', 'missing', Field),
    /^Error: showcase page: #missing is no Field$/,
    'a page without the element names it',
  );
});
