const crypto = require('node:crypto');
const { decodeEntities, htmlToText, excerpt, redact } = require('./text');

function tag(item, name) {
  const found = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  if (!found) return '';
  const cdata = found[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return cdata ? cdata[1].trim() : decodeEntities(found[1].trim());
}

