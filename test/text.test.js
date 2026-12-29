const test = require('node:test');
const assert = require('node:assert');
const { htmlToText, redact, isMatch } = require('../lib/text');

test('htmlToText drops the poster and decodes entities', () => {
  const html = '<p><img src="x.jpg"/></p> <p>it didn&#039;t work</p>';
  assert.strictEqual(htmlToText(html), "it didn't work");
});

test('redact hides the title and its stem', () => {
  const out = redact('Jumanji is back. jumanji: open world!', 'Jumanji: Open World');
  assert.ok(!/jumanji/i.test(out));
});

test('redact leaves short words alone', () => {
  assert.strictEqual(redact('I looked up at Up', 'Up'), 'I looked up at █████');
});

test('isMatch forgives typos and articles', () => {
  assert.ok(isMatch('grand budapest hotl', 'The Grand Budapest Hotel'));
  assert.ok(isMatch('Rocky 2', 'Rocky II'));
});

test('isMatch rejects the wrong sequel', () => {
  assert.ok(!isMatch('Toy Story 4', 'Toy Story 5'));
  assert.ok(!isMatch('', 'Heat'));
});

test('decodeEntities handles named and numeric forms', () => {
  const { decodeEntities } = require('../lib/text');
  assert.strictEqual(decodeEntities('A &amp; B &#x41; &#66; &bogus;'), 'A & B A B &bogus;');
});

test('excerpt cuts long text at a sentence', () => {
  const { excerpt } = require('../lib/text');
  const out = excerpt('One sentence here. '.repeat(50), 100);
  assert.ok(out.length <= 102);
  assert.ok(out.endsWith('. …'));
});
