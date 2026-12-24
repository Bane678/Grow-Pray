import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TREE_FEET, stageNames, standAt } from './treeFeet.ts';
import { measure, treePictures } from '../scripts/measure-tree-feet.mjs';

test('every tree picture was measured as it is now', () => {
  const pictures = treePictures();
  assert.ok(pictures.length >= 33);
  for (const [name, file] of pictures) {
    assert.ok(TREE_FEET[name], `${name} is missing. Run: node scripts/measure-tree-feet.mjs`);
    assert.deepEqual([...TREE_FEET[name]], measure(file), `${name} has changed. Run: node scripts/measure-tree-feet.mjs`);
  }
});

test('every kind of tree in the shop can be stood on a tile at all four stages', () => {
  const shop = fs.readFileSync(new URL('../components/ShopModal.tsx', import.meta.url), 'utf8');
  const kinds = [...shop.slice(shop.indexOf('TREE_CATALOG'), shop.indexOf('Coin packages')).matchAll(/^    id: '(\w+)'/gm)].map((m) => m[1]);
  assert.ok(kinds.length >= 8);
  for (const kind of kinds) for (const name of stageNames(kind)) assert.ok(TREE_FEET[name], name);
});

test('the middle of the base lands on the middle of the tile', () => {
  for (const [name, [middle, bottom, base]] of Object.entries(TREE_FEET)) {
    const at = standAt(name, 100, 149);
    assert.ok(Math.abs(at.left + middle * 100) < 1e-9, name);
    // The front of the round base is half its depth in front of the middle.
    assert.ok(Math.abs(at.top + bottom * 149 - (base * 100 * (720 / 1456)) / 2) < 1e-9, name);
  }
});
