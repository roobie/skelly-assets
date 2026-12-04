// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isList } from '../../site/isList.mjs';

test('a list is told from what only looks like one', () => {
  assert.equal(isList([]), true, 'an empty list is a list');
  assert.equal(isList([1, 'a', null]), true, 'a list of mixed items is a list');
  assert.equal(isList({ length: 1, 0: 'a' }), false, 'an object with a length is no list');
  assert.equal(isList('ab'), false, 'a string is no list');
  assert.equal(isList(null), false, 'null is no list');
});
