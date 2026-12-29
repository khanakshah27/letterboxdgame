const test = require('node:test');
const assert = require('node:assert');
const { pick } = require('../lib/daily');

const reviews = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, title: `Film ${i % 8}`, year: 2000 }));

test('the same date gives the same five films', () => {
  const first = pick('2026-12-29', reviews);
  assert.deepStrictEqual(pick('2026-12-29', [...reviews].reverse()), first);
  assert.strictEqual(new Set(first.map((r) => r.title)).size, 5);
});
