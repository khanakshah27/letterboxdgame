const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./lib/pool');
const { daily } = require('./lib/daily');
const { isMatch } = require('./lib/text');
const { createRooms, RoomError } = require('./lib/rooms');
const { findFilmReview } = require('./lib/film');
const { createGenres } = require('./lib/genres');

const genres = createGenres({ lists: require('./genres.json'), pool });

const rooms = createRooms({ pool });

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100000) throw new Error('Body too large');
  }
  return raw ? JSON.parse(raw) : {};
}

// a saved daily round may be older than the pool entry, so prefer the pool's copy
const question = (round) => {
  const { id, text, author, rating, liked, watched, rewatch } = pool.get(round.id) ?? round;
  return { id, text, author, rating, liked, watched, rewatch };
};
const answer = (round) => {
  const { title, year, link, author, poster } = pool.get(round.id) ?? round;
  return { title, year, link, author, poster };
};

// daily rounds are saved to disk, so look there too
const findReview = (id) => pool.get(id) ?? genres.get(id)
  ?? daily(pool.all()).rounds.find((r) => r.id === id);

async function api(req, res, route) {
  await ready;
  if (req.method === 'GET' && route === '/api/daily') {
    const { date, rounds } = daily(pool.all());
    if (!rounds.length) return json(res, 503, { error: 'Still loading reviews, try again shortly.' });
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    return json(res, 200, { date, nextIn: midnight - Date.now(), rounds: rounds.map(question) });
  }
  // newly released films may be missing from films.json
  if (req.method === 'GET' && route === '/api/titles') {
    return json(res, 200, [...new Set([...pool.all().map((r) => r.title), ...genres.titles()])].sort());
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'Not found' });

  const body = await readBody(req);
  if (route.startsWith('/api/room/')) {
    const action = route.slice('/api/room/'.length);
    try {
      if (action === 'create') return json(res, 200, rooms.create(body));
      if (action === 'join') return json(res, 200, rooms.join(body));
      let found;
      if (action === 'add' && !String(body.clue ?? '').trim()) {
        rooms.act('state', body); // only players in a room may trigger a fetch
        const title = String(body.title ?? '').trim().slice(0, 100);
        found = await findFilmReview(title, Number(body.year) || null, pool).catch((err) => {
          console.warn(`Review lookup failed: ${err.message}`);
          throw new RoomError('Could not reach Letterboxd. Write your own clue instead.', 502);
        });
      }
      return json(res, 200, rooms.act(action, body, found));
    } catch (err) {
      if (err instanceof RoomError) return json(res, err.status, { error: err.message });
      throw err;
    }
  }
  if (route === '/api/random') {
    const seen = Array.isArray(body.seen) ? body.seen : [];
    const review = genres.has(body.genre) ? await genres.random(body.genre, seen) : pool.random(seen);
    if (!review) return json(res, 503, { error: 'Still loading reviews, try again shortly.' });
    return json(res, 200, question(review));
  }

  const review = findReview(body.id);
  if (!review) return json(res, 404, { error: 'Unknown review' });

  if (route === '/api/guess') {
    const correct = isMatch(String(body.guess ?? '').slice(0, 200), review.title);
    return json(res, 200, correct ? { correct, answer: answer(review) } : { correct });
  }
  if (route === '/api/hint') {
    return json(res, 200, body.level === 2 ? { poster: answer(review).poster } : { year: review.year });
  }
  if (route === '/api/giveup') return json(res, 200, { answer: answer(review) });
  return json(res, 404, { error: 'Not found' });
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };

function serveFile(res, route) {
  const file = path.join(PUBLIC, route === '/' ? 'index.html' : route);
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(PUBLIC + path.sep) || !type) return json(res, 404, { error: 'Not found' });
  fs.readFile(file, (err, data) => {
    if (err) return json(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const route = new URL(req.url, 'http://localhost').pathname;
    if (route.startsWith('/api/')) await api(req, res, route);
    else serveFile(res, route);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 400, { error: 'Bad request' });
  }
});

const ready = pool.refresh().catch(console.error);
server.listen(PORT, () => console.log(`Boxdletter listening on port ${PORT}`));
setInterval(() => pool.refresh().catch(console.error), 6 * 60 * 60 * 1000);
