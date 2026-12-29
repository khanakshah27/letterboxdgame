const { fetchFeed } = require('./feed');
const store = require('./store');
const { isWitty } = require('./wit');
const reviewers = require('../reviewers.json');

const reviews = new Map(store.load('pool.json', []).map((r) => [r.id, r]));

const size = () => reviews.size;
const get = (id) => reviews.get(id);
const all = () => [...reviews.values()];

async function refresh() {
  const failed = [];
  // small batches: quick to start up, still gentle with the site
  for (let i = 0; i < reviewers.length; i += 4) {
    const batch = await Promise.allSettled(reviewers.slice(i, i + 4).map(fetchFeed));
    for (const result of batch) {
      if (result.status === 'rejected') failed.push(result.reason.message);
      else for (const review of result.value) reviews.set(review.id, review);
    }
  }
  store.save('pool.json', all());
  if (failed.length) console.warn(`Skipped feeds: ${failed.join('; ')}`);
  console.log(`Review pool: ${size()}`);
}

function random(seen = []) {
  const skip = new Set(seen);
  const unseen = all().filter((r) => !skip.has(r.id));
  // fall back to the rest once the witty ones run out
  let choices = unseen.filter(isWitty);
  if (!choices.length) choices = unseen.length ? unseen : all();
  return choices[Math.floor(Math.random() * choices.length)];
}

module.exports = { size, get, all, refresh, random };
