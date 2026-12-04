// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countBy } from '../../site/countBy.mjs';

test('findings are counted by the value of a key, in the order each value first shows', () => {
  const pokes = [{ bone: 'hand' }, { bone: 'arm' }, { bone: 'hand' }, { bone: 'constructor' }];
  assert.equal(
    countBy(pokes, 'bone'),
    'hand 2, arm 1, constructor 1',
    'each bone is told with its count in the order it first shows',
  );
  assert.equal(countBy([], 'bone'), '', 'no findings are told as nothing');
});

test('a value that reads as an integer is counted where it first shows, not ahead of the others', () => {
  const sinks = [{ piece: 'jacket' }, { piece: '2' }, { piece: 'jacket' }, { piece: '1' }];
  assert.equal(
    countBy(sinks, 'piece'),
    'jacket 2, 2 1, 1 1',
    'the integer-like pieces 2 and 1 stay behind jacket, where each first shows',
  );
});
