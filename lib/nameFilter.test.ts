// Run with:  npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { containsProfanity } from './nameFilter.ts';

test('common names that merely contain a blocked term are accepted', () => {
  const names = [
    'Hassan', 'Hassana', 'Yassir', 'Yassin', 'Yasser', 'Nasser', 'Nassim', 'Qassim',
    'Cassim', 'Bassam', 'Wassim', 'Massoud', 'Assia', 'Sadik', 'Siddik', 'Dikra',
    'Ashton', 'Kanal', 'Hancock', 'Abu Hassan', 'Umm Yassir', "Sa'dik",
  ];
  for (const name of names) {
    assert.equal(containsProfanity(name), false, `${name} should be accepted`);
  }
});

test('names in other scripts are accepted', () => {
  for (const name of ['حسان', 'ياسر', 'فاطمة', 'Zoë', 'Åsa']) {
    assert.equal(containsProfanity(name), false, `${name} should be accepted`);
  }
});

test('a blocked term standing as its own word is still rejected', () => {
  for (const text of ['ass', 'Ass', 'big ass', 'fuck', 'Fuck You', 'shit-head', 'b1tch', 'mr. dick']) {
    assert.equal(containsProfanity(text), true, `${text} should be rejected`);
  }
});

test('empty and whitespace-only input is not profanity', () => {
  assert.equal(containsProfanity(''), false);
  assert.equal(containsProfanity('   '), false);
});
