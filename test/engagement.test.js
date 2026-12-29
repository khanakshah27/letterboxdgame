const test = require('node:test');
const assert = require('node:assert');
const { summarise } = require('../public/stats');
const { matches } = require('../public/suggest');

test('streak survives until the end of the next day', () => {
  const history = { '2026-12-27': [10], '2026-12-28': [8], '2026-12-29': [0] };
  assert.deepStrictEqual(summarise(history, '2026-12-30'), { played: 3, streak: 3, best: 3, average: 6 });
  assert.strictEqual(summarise(history, '2026-12-31').streak, 0);
});

test('a missed day starts a new run', () => {
  const stats = summarise({ '2026-12-30': [10], '2026-12-31': [10], '2027-01-02': [10] }, '2027-01-02');
  assert.strictEqual(stats.streak, 1);
  assert.strictEqual(stats.best, 2);
});

test('suggestions put titles that start with the query first', () => {
  const titles = ['The Heat', 'Heat', 'Amélie', 'Up'];
  assert.deepStrictEqual(matches(titles, 'hea'), ['Heat', 'The Heat']);
  assert.deepStrictEqual(matches(titles, 'ame'), ['Amélie']);
  assert.deepStrictEqual(matches(titles, 'h'), []);
});
