// Multiplayer rooms. Held in memory, so a server restart ends any game in progress.
const crypto = require('node:crypto');
const { isMatch, redact } = require('./text');

const LIMITS = { rooms: 500, guesses: 3, name: 20, title: 100, clue: 400 };
const ROUND_MS = 90 * 1000;
const AWAY_MS = 20 * 1000;
const EXPIRE_MS = 2 * 60 * 60 * 1000;
// no 0/O or 1/I, so a code can be read out loud
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class RoomError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const newId = () => crypto.randomBytes(8).toString('hex');

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function createRooms({ pool, now = Date.now }) {
  const rooms = new Map();

  function addPlayer(room, rawName) {
    const name = clean(rawName, LIMITS.name);
    if (!name) throw new RoomError('Enter your name.');
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw new RoomError('Someone in the room already has that name.');
    }
    const player = { id: newId(), token: newId(), name, score: 0, seen: now() };
    room.players.push(player);
    return { code: room.code, token: player.token };
  }

  function create({ name }) {
    for (const [code, room] of rooms) {
      if (now() - room.touched > EXPIRE_MS) rooms.delete(code);
    }
    if (rooms.size >= LIMITS.rooms) throw new RoomError('Too many rooms are open. Try again later.', 503);
    let code;
    do {
      code = Array.from({ length: 5 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
    } while (rooms.has(code));
    const room = { code, players: [], movies: [], phase: 'lobby', rounds: [], index: 0, touched: now() };
    const joined = addPlayer(room, name);
    rooms.set(code, room);
    return joined;
  }

  function find(code) {
    const room = rooms.get(clean(code, 10).toUpperCase());
    if (!room) throw new RoomError('No room with that code.', 404);
    return room;
  }

  const join = ({ code, name }) => addPlayer(find(code), name);

  const present = (player) => now() - player.seen <= AWAY_MS;
  // the longest-standing player who is still around runs the room
  const host = (room) => room.players.find(present) ?? room.players[0];
  const round = (room) => room.rounds[room.index];
  const turn = (room, player) => {
    const { turns } = round(room);
    if (!turns.has(player.id)) turns.set(player.id, { wrong: 0, hinted: false, done: false, points: 0 });
    return turns.get(player.id);
  };

  // a round ends when time is up or nobody present is still guessing
  function settle(room) {
    if (room.phase !== 'playing') return;
    const current = round(room);
    const waiting = room.players.some(
      (p) => p.id !== current.by && present(p) && !turn(room, p).done,
    );
    if (!waiting || now() >= current.deadline) room.phase = 'reveal';
  }

  function begin(room, index) {
    room.index = index;
    room.phase = 'playing';
    round(room).deadline = now() + ROUND_MS;
    round(room).turns = new Map();
  }

  function view(room, player) {
    const state = {
      code: room.code,
      phase: room.phase,
      you: player.id,
      host: host(room).id,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        away: !present(p),
        done: room.phase === 'playing' && Boolean(round(room).turns.get(p.id)?.done),
      })),
    };
    if (room.phase === 'lobby') {
      // other people's movies stay secret
      state.movieCount = room.movies.length;
      state.yourMovies = room.movies
        .filter((m) => m.by === player.id)
        .map(({ id, title, year }) => ({ id, title, year }));
      return state;
    }
    if (room.phase === 'over') return state;

    const current = round(room);
    const mine = turn(room, player);
    state.round = {
      number: room.index + 1,
      total: room.rounds.length,
      text: current.text,
      author: current.author,
      custom: Boolean(current.written),
      yours: current.by === player.id,
      timeLeft: Math.max(0, current.deadline - now()),
      guessesLeft: LIMITS.guesses - mine.wrong,
      done: mine.done,
      points: mine.points,
      year: mine.hinted ? current.year : null,
      hasYear: Boolean(current.year),
    };
    if (room.phase === 'reveal') {
      const { title, year, link = null, poster = null } = current;
      state.round.answer = { title, year, link, poster };
    }
    return state;
  }

  const actions = {
    state() {},

    // `found` is a Letterboxd review supplied by the server, never by the player
    add(room, player, { title, year, clue }, found) {
      if (room.phase !== 'lobby') throw new RoomError('Movies can only be added before the game starts.');
      const name = clean(title, LIMITS.title);
      const text = clean(clue, LIMITS.clue);
      if (!name) throw new RoomError('A movie needs a title.');
      if (!text && !found) throw new RoomError('No Letterboxd review found. Check the title and year, or write your own clue.');
      const released = Number(year);
      room.movies.push({
        id: newId(),
        by: player.id,
        written: Boolean(text),
        author: text ? player.name : found.author,
        title: text ? name : found.title,
        year: Number.isInteger(released) && released >= 1880 && released <= 2100 ? released : (found?.year ?? null),
        text: redact(text || found.text, text ? name : found.title),
        link: text ? null : found.link,
        poster: text ? null : found.poster,
      });
    },

    remove(room, player, { movieId }) {
      if (room.phase !== 'lobby') throw new RoomError('The game has already started.');
      room.movies = room.movies.filter((m) => !(m.id === movieId && m.by === player.id));
    },

    start(room, player, { randomCount }) {
      if (room.phase !== 'lobby') throw new RoomError('The game has already started.');
      if (player !== host(room)) throw new RoomError('Only the host can start.', 403);
      if (room.players.length < 2) throw new RoomError('You need at least two players.');

      const wanted = Math.max(0, Math.floor(Number(randomCount)) || 0);
      const seen = [];
      const titles = new Set(room.movies.map((m) => m.title.toLowerCase()));
      const picked = [];
      while (picked.length < wanted) {
        const review = pool.random(seen);
        if (!review || seen.includes(review.id)) break;
        seen.push(review.id);
        if (titles.has(review.title.toLowerCase())) continue;
        titles.add(review.title.toLowerCase());
        picked.push(review);
      }
      const rounds = shuffle([...room.movies, ...picked].map((r) => ({ ...r })));
      if (!rounds.length) throw new RoomError('Add a movie or choose some random reviews.');
      room.rounds = rounds;
      for (const p of room.players) p.score = 0;
      begin(room, 0);
    },

    guess(room, player, { guess, number }) {
      const current = playable(room, player, number);
      const mine = turn(room, player);
      if (isMatch(clean(guess, LIMITS.title), current.title)) {
        mine.done = true;
        mine.points = mine.hinted ? 8 : 10;
        player.score += mine.points;
        return { correct: true };
      }
      mine.wrong += 1;
      mine.done = mine.wrong >= LIMITS.guesses;
      return { correct: false };
    },

    hint(room, player, { number }) {
      playable(room, player, number);
      turn(room, player).hinted = true;
    },

    pass(room, player, { number }) {
      playable(room, player, number);
      turn(room, player).done = true;
    },

    next(room, player, { number }) {
      if (player !== host(room)) throw new RoomError('Only the host can do that.', 403);
      // a double click must not skip a round
      if (!['playing', 'reveal'].includes(room.phase) || number !== room.index + 1) return;
      if (room.phase === 'playing') room.phase = 'reveal';
      else if (room.index + 1 < room.rounds.length) begin(room, room.index + 1);
      else room.phase = 'over';
    },

    again(room, player) {
      if (player !== host(room)) throw new RoomError('Only the host can do that.', 403);
      if (room.phase !== 'over') return;
      room.phase = 'lobby';
      room.movies = [];
      room.rounds = [];
      for (const p of room.players) p.score = 0;
    },

    leave(room, player) {
      room.players = room.players.filter((p) => p !== player);
      if (room.phase === 'lobby') room.movies = room.movies.filter((m) => m.by !== player.id);
      if (!room.players.length) rooms.delete(room.code);
    },
  };

  function playable(room, player, number) {
    if (room.phase !== 'playing' || number !== room.index + 1) throw new RoomError('That round is over.');
    const current = round(room);
    if (current.by === player.id) throw new RoomError('This is your own movie.');
    if (turn(room, player).done) throw new RoomError('You have finished this round.');
    return current;
  }

  function act(name, body, found) {
    const room = find(body.code);
    const player = room.players.find((p) => p.token === body.token);
    if (!player) throw new RoomError('You are not in this room.', 403);
    if (!Object.hasOwn(actions, name)) throw new RoomError('Not found', 404);
    player.seen = room.touched = now();
    settle(room);
    const result = actions[name](room, player, body, found);
    if (name === 'leave') return { left: true };
    settle(room);
    return { ...result, state: view(room, player) };
  }

  return { create, join, act };
}

module.exports = { createRooms, RoomError, LIMITS, ROUND_MS, AWAY_MS };
