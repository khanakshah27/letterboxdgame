const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./lib/pool');
const { daily } = require('./lib/daily');
const { isMatch } = require('./lib/text');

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
const findReview = (id) => pool.get(id) ?? daily(pool.all()).rounds.find((r) => r.id === id);

async function api(req, res, route) {
  await ready;
  if (req.method === 'GET' && route === '/api/daily') {
    const { date, rounds } = daily(pool.all());
    if (!rounds.length) return json(res, 503, { error: 'Still loading reviews, try again shortly.' });
    return json(res, 200, { date, rounds: rounds.map(question) });
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'Not found' });

  const body = await readBody(req);
  if (route === '/api/random') {
    const review = pool.random(Array.isArray(body.seen) ? body.seen : []);
    if (!review) return json(res, 503, { error: 'Still loading reviews, try again shortly.' });
    return json(res, 200, question(review));
  }

  const review = findReview(body.id);
  if (!review) return json(res, 404, { error: 'Unknown review' });

  if (route === '/api/guess') {
    const correct = isMatch(String(body.guess ?? '').slice(0, 200), review.title);
    return json(res, 200, correct ? { correct, answer: answer(review) } : { correct });
  }
  if (route === '/api/hint') return json(res, 200, { year: review.year });
  if (route === '/api/giveup') return json(res, 200, { answer: answer(review) });
  return json(res, 404, { error: 'Not found' });
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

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
