import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSharedTiles, deadTreeStands, DEAD_TREE_PLACES } from './deadTrees.ts';

const { row, col } = DEAD_TREE_PLACES[0];
const key = `${row},${col}`;

test('nothing can be planted where a dead tree stands, until it is cut down', () => {
  assert.equal(deadTreeStands(row, col, []), true);
  assert.equal(deadTreeStands(row, col, [key]), false);
  assert.equal(deadTreeStands(10, 10, []), false);
});

test('the five green starting tiles never hold a dead tree', () => {
  for (const [r, c] of [[10, 10], [9, 10], [11, 10], [10, 9], [10, 11]]) assert.equal(deadTreeStands(r, c, []), false);
});

test('a garden that already has two trees on one tile keeps the planted one', () => {
  assert.deepEqual(clearSharedTiles([], { [key]: {}, '10,9': {} }), [key]);
  const removed = [key];
  assert.equal(clearSharedTiles(removed, { [key]: {} }), removed);
});
