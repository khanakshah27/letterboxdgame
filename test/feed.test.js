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

