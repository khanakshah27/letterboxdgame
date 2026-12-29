const { fetchFeed } = require('./feed');
const store = require('./store');
const reviewers = require('../reviewers.json');

const reviews = new Map(store.load('pool.json', []).map((r) => [r.id, r]));

const size = () => reviews.size;
const get = (id) => reviews.get(id);
const all = () => [...reviews.values()];

