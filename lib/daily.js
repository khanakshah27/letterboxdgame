const crypto = require('node:crypto');
const store = require('./store');

const ROUNDS = 5;

const rank = (date, id) => crypto.createHash('sha256').update(`${date}:${id}`).digest('hex');

function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function pick(date, reviews, count = ROUNDS) {
  const films = new Set();
  return reviews
    .map((r) => [rank(date, r.id), r])
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, r]) => r)
    .filter((r) => {
      const key = `${r.title}:${r.year}`;
      if (films.has(key)) return false;
      films.add(key);
      return true;
    })
    .slice(0, count);
}

function daily(reviews, date = today()) {
  const saved = store.load('daily.json', {});
  if (!saved[date]) {
    const chosen = pick(date, reviews);
    if (chosen.length < ROUNDS) return { date, rounds: chosen };
    saved[date] = chosen;
    store.save('daily.json', saved);
  }
  return { date, rounds: saved[date] };
}

module.exports = { daily, pick, today, ROUNDS };
