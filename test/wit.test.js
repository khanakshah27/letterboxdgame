const test = require('node:test');
const assert = require('node:assert');
const { isWitty } = require('../lib/wit');

test('a jokey one-liner counts as witty', () => {
  assert.ok(isWitty({ text: 'we listen and we dont judge gone wrong' }));
});

test('essays and bland praise do not', () => {
  assert.ok(!isWitty({ text: 'The performances and cinematography elevate a thin screenplay.' }));
  assert.ok(!isWitty({ text: 'I really loved this, so good!' }));
});
