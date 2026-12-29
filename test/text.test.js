const test = require('node:test');
const assert = require('node:assert');
const { htmlToText, redact, isMatch } = require('../lib/text');

test('htmlToText drops the poster and decodes entities', () => {
  const html = '<p><img src="x.jpg"/></p> <p>it didn&#039;t work</p>';
  assert.strictEqual(htmlToText(html), "it didn't work");
});

