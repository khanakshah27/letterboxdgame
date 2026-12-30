const test = require('node:test');
const assert = require('node:assert');
const { createRooms, ROUND_MS, AWAY_MS } = require('../lib/rooms');

const review = { id: 'p1', title: 'Heat', year: 1995, text: 'coffee', author: 'someone' };

function setup() {
  let time = 0;
  const rooms = createRooms({ pool: { random: () => review }, now: () => time });
  const host = rooms.create({ name: 'Asha' });
  const guest = rooms.join({ code: host.code.toLowerCase(), name: 'Ben' });
  const act = (who, name, body) => rooms.act(name, { ...who, ...body });
  return { rooms, host, guest, act, wait: (ms) => (time += ms) };
}

test('a custom movie stays secret and its owner sits out', () => {
  const { host, guest, act } = setup();
  act(guest, 'add', { title: 'Jaws', year: '1975', clue: 'Jaws made me skip the beach' });
  const lobby = act(host, 'state').state;
  assert.strictEqual(lobby.movieCount, 1);
  assert.deepStrictEqual(lobby.yourMovies, []);

  const { state } = act(host, 'start', { randomCount: 0 });
  assert.ok(!state.round.text.includes('Jaws'));
  assert.strictEqual(state.round.answer, undefined);
  assert.throws(() => act(guest, 'guess', { guess: 'Jaws', number: 1 }), /your own/);

  const solved = act(host, 'guess', { guess: 'jaws', number: 1 });
  assert.strictEqual(solved.state.phase, 'reveal');
  assert.strictEqual(solved.state.round.answer.title, 'Jaws');
  assert.strictEqual(act(host, 'next', { number: 1 }).state.phase, 'over');
});

test('three wrong guesses finish a turn and the hint costs points', () => {
  const { host, guest, act } = setup();
  act(host, 'start', { randomCount: 3 });
  for (let i = 0; i < 3; i++) act(guest, 'guess', { guess: 'Up', number: 1 });
  assert.throws(() => act(guest, 'guess', { guess: 'Heat', number: 1 }), /finished/);
  assert.strictEqual(act(host, 'hint', { number: 1 }).state.round.year, 1995);
  const { state } = act(host, 'guess', { guess: 'Heat', number: 1 });
  assert.strictEqual(state.players[0].score, 8);
  assert.strictEqual(state.round.total, 1, 'the same film is not repeated');
});

test('an empty clue uses the review that was found', () => {
  const { host, guest, act, rooms } = setup();
  assert.throws(() => act(guest, 'add', { title: 'Jaws', clue: '' }), /No Letterboxd review/);
  const found = { title: 'Jaws', year: 1975, text: 'Jaws rules', author: 'Karsten', link: 'l', poster: 'p' };
  rooms.act('add', { ...guest, title: 'jaws', clue: '' }, found);
  const { state } = act(host, 'start', { randomCount: 0 });
  assert.strictEqual(state.round.author, 'Karsten');
  assert.strictEqual(state.round.custom, false);
  assert.ok(!state.round.text.includes('Jaws'));
});

test('players and movies are not capped', () => {
  const { rooms, host, act } = setup();
  for (let i = 0; i < 40; i++) rooms.join({ code: host.code, name: `p${i}` });
  for (let i = 0; i < 20; i++) act(host, 'add', { title: `Film ${i}`, clue: 'a clue' });
  const { state } = act(host, 'start', { randomCount: 50 });
  assert.strictEqual(state.players.length, 42);
  assert.strictEqual(state.round.total, 21, 'every custom movie plus the one review available');
});

test('only the host starts, and names are unique', () => {
  const { rooms, host, guest, act } = setup();
  assert.throws(() => act(guest, 'start', { randomCount: 1 }), /host/);
  assert.throws(() => rooms.join({ code: host.code, name: 'ben' }), /name/);
  assert.throws(() => rooms.join({ code: 'NOPE1', name: 'Cy' }), /No room/);
  assert.throws(() => rooms.act('state', { code: host.code, token: 'x' }), /not in this room/);
});

test('rounds time out, and an absent host is replaced', () => {
  const { host, guest, act, wait } = setup();
  act(host, 'start', { randomCount: 1 });
  wait(ROUND_MS);
  assert.strictEqual(act(guest, 'state').state.phase, 'reveal');
  wait(AWAY_MS + 1);
  const { state } = act(guest, 'state');
  assert.strictEqual(state.host, state.you);
});
