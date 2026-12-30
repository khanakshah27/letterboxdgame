const test = require('node:test');
const assert = require('node:assert');
const { slugs, findFilmReview } = require('../lib/film');

const block = (body) => `<div class="attribution-block -large">
<a href="/kurstboy/film/jaws/" class="context">Review by <strong class="displayname">Karsten</strong></a>
<div class="body-text -prose js-review-body" lang="en"><p>${body}</p></div></div>`;
const page = `<meta property="og:title" content="Jaws (1975)">${block('glad sharks aren’t real')}`;
const empty = { all: () => [] };
const reply = (status, body) => async () => ({ status, ok: status === 200, text: async () => body });

test('addresses are tried with the year first', () => {
  assert.deepStrictEqual(slugs('Amélie', 2001), ['amelie-2001', 'amelie']);
  assert.deepStrictEqual(slugs("Schindler's List"), ['schindlers-list']);
});

test('a review is read from the film page', async () => {
  const found = await findFilmReview('jaws', 1975, empty, reply(200, page));
  assert.strictEqual(found.text, 'glad sharks aren’t real');
  assert.strictEqual(found.author, 'Karsten');
  assert.strictEqual(found.link, 'https://letterboxd.com/kurstboy/film/jaws/');
});

test('the wrong film or a missing page finds nothing', async () => {
  assert.strictEqual(await findFilmReview('Jaws', 1999, empty, reply(200, page)), null);
  assert.strictEqual(await findFilmReview('Nope', null, empty, reply(404, '')), null);
});

test('the pool is used before fetching', async () => {
  const pool = { all: () => [{ title: 'Jaws', year: 1975, text: 'from the pool' }] };
  const found = await findFilmReview('Jaws', null, pool, () => assert.fail('should not fetch'));
  assert.strictEqual(found.text, 'from the pool');
});
