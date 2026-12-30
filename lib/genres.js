// Genre rounds for Unlimited. Kept apart from the pool so Daily is not affected.
const crypto = require('node:crypto');
const film = require('./film');
const { redact } = require('./text');

const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);
const filmKey = (title, year) => `g-${hash(`${title}:${year}`)}`;

function createGenres({ lists, pool, fetchReviews = film.fetchFilmReviews }) {
  const cache = new Map(); // film key -> reviews
  const byId = new Map();

  async function load([title, year]) {
    const key = filmKey(title, year);
    if (cache.has(key)) return cache.get(key);
    let found = null;
    try {
      found = await fetchReviews(title, year);
    } catch (err) {
      console.warn(`Review lookup failed: ${err.message}`);
    }
    // not cached, so a passing failure is tried again another time
    if (!found) return film.inPool(title, year, pool).map((r) => ({ ...r, id: `${key}-${r.id}` }));
    const reviews = found.map((r) => {
      const review = { ...r, id: `${key}-${hash(r.link ?? r.text)}`, text: redact(r.text, r.title) };
      byId.set(review.id, review);
      return review;
    });
    cache.set(key, reviews);
    return reviews;
  }

  async function random(genre, seen = []) {
    const films = lists[genre].films;
    const played = new Set(seen.map((id) => String(id).slice(0, 12)));
    const unseen = films.filter(([t, y]) => !played.has(filmKey(t, y)));
    const choices = [...(unseen.length ? unseen : films)];
    // a few films in case one cannot be loaded
    for (let tries = 0; tries < 4 && choices.length; tries++) {
      const [picked] = choices.splice(crypto.randomInt(choices.length), 1);
      const reviews = await load(picked);
      if (reviews.length) {
        const review = film.choose(reviews);
        byId.set(review.id, review);
        return review;
      }
    }
    return null;
  }

  return {
    has: (genre) => Object.hasOwn(lists, genre),
    get: (id) => byId.get(id),
    titles: () => Object.values(lists).flatMap((g) => g.films.map(([title]) => title)),
    random,
  };
}

module.exports = { createGenres };
