const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { createGenres } = require('../lib/genres');
const lists = require('../genres.json');

const small = { marvel: { films: [['Iron Man', 2008], ['Thor', 2011]] } };
const review = (title, year) => ({ title, year, text: `${title} rules`, author: 'a', link: title });
const empty = { all: () => [] };

test('a genre gives unseen films with the title hidden, and remembers them', async () => {
  const genres = createGenres({ lists: small, pool: empty, fetchReviews: async (t, y) => [review(t, y)] });
  const first = await genres.random('marvel');
  const second = await genres.random('marvel', [first.id]);
  assert.notStrictEqual(second.title, first.title);
  assert.ok(!first.text.includes(first.title));
  assert.strictEqual(genres.get(first.id), first);
});

test('a failed lookup gives nothing rather than crashing', async () => {
  const genres = createGenres({ lists: small, pool: empty, fetchReviews: async () => { throw new Error('403'); } });
  assert.strictEqual(await genres.random('marvel'), null);
  assert.strictEqual(genres.has('constructor'), false);
});

test('every genre on the page has a film list', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const options = [...html.matchAll(/<option value="(\w+)">/g)].map((m) => m[1]);
  assert.deepStrictEqual(options, Object.keys(lists));
});
