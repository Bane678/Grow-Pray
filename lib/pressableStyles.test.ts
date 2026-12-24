import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// NativeWind turns a style function into an empty style on the phone. It
// typechecks and looks right in a browser, then the button has no shape in the
// real app. Version 1.0.1 (27) went to TestFlight like that.
test('nothing is styled with a function, which NativeWind drops on the phone', () => {
  const files = ['App.tsx', ...readdirSync('components', { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => `components/${f}`)];
  assert.ok(files.length > 10);
  const bad = files.filter((f) => /\bstyle=\{\s*(\([^)]*\)|\w+)\s*=>/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});
