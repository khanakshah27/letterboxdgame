const fs = require('node:fs');
const path = require('node:path');

const DATA = path.join(__dirname, '..', 'data');

function load(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

function save(name, value) {
  fs.mkdirSync(DATA, { recursive: true });
  const target = path.join(DATA, name);
  fs.writeFileSync(`${target}.tmp`, JSON.stringify(value));
  fs.renameSync(`${target}.tmp`, target);
}

module.exports = { load, save };
