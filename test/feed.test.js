const test = require('node:test');
const assert = require('node:assert');
const { parseFeed } = require('../lib/feed');

const item = (guid, body) => `<item><guid>${guid}</guid>
<letterboxd:filmTitle>Heat</letterboxd:filmTitle>
<letterboxd:filmYear>1995</letterboxd:filmYear>
<description><![CDATA[<p>${body}</p>]]></description></item>`;

const long = 'Two men who are very good at their jobs share a coffee in Heat and it rules.';

test('parseFeed keeps reviews and hides the title', () => {
  const [review] = parseFeed(item('letterboxd-review-1', long));
  assert.strictEqual(review.year, 1995);
  assert.ok(!review.text.includes('Heat'));
});

test('parseFeed skips spoilers, diary entries and tiny reviews', () => {
  const xml =
    item('letterboxd-review-2', `This review may contain spoilers. ${long}`) +
    item('letterboxd-watch-3', long) +
    item('letterboxd-review-4', 'good one');
  assert.deepStrictEqual(parseFeed(xml), []);
});

test('parseFeed reads the like, watch date and rewatch flag', () => {
  const extra = `<letterboxd:memberLike>Yes</letterboxd:memberLike>
<letterboxd:watchedDate>2026-04-26</letterboxd:watchedDate>
<letterboxd:rewatch>Yes</letterboxd:rewatch></item>`;
  const [review] = parseFeed(item('letterboxd-review-5', long).replace('</item>', extra));
  assert.strictEqual(review.liked, true);
  assert.strictEqual(review.watched, '2026-04-26');
  assert.strictEqual(review.rewatch, true);
});

test('parseFeed reads the poster address', () => {
  const [review] = parseFeed(item('letterboxd-review-6', `<img src="https://example.com/p.jpg"/> ${long}`));
  assert.strictEqual(review.poster, 'https://example.com/p.jpg');
});
