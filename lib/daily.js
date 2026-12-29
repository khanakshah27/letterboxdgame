const crypto = require('node:crypto');
const store = require('./store');

const ROUNDS = 5;

const rank = (date, id) => crypto.createHash('sha256').update(`${date}:${id}`).digest('hex');

function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

