const crypto = require('node:crypto');
const { decodeEntities, htmlToText, excerpt, redact } = require('./text');

function tag(item, name) {
  const found = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  if (!found) return '';
  const cdata = found[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return cdata ? cdata[1].trim() : decodeEntities(found[1].trim());
}

function toReview(item) {
  const guid = tag(item, 'guid');
  const title = tag(item, 'letterboxd:filmTitle');
  const year = Number(tag(item, 'letterboxd:filmYear'));
  if (!guid.startsWith('letterboxd-review-') || !title || !year) return null;

  const body = htmlToText(tag(item, 'description'));
  if (/may contain spoilers/i.test(body) || body.length < 60) return null;

  return {
    id: crypto.createHash('sha256').update(guid).digest('hex').slice(0, 16),
    title,
    year,
    text: redact(excerpt(body), title),
    author: tag(item, 'dc:creator'),
    rating: Number(tag(item, 'letterboxd:memberRating')) || null,
    liked: tag(item, 'letterboxd:memberLike') === 'Yes',
    watched: tag(item, 'letterboxd:watchedDate') || null,
    rewatch: tag(item, 'letterboxd:rewatch') === 'Yes',
    link: tag(item, 'link'),
    poster: tag(item, 'description').match(/<img[^>]+src="(https:[^"]+)"/)?.[1] ?? null,
    published: Date.parse(tag(item, 'pubDate')) || 0,
  };
}

function parseFeed(xml) {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map(toReview).filter(Boolean);
}

async function fetchFeed(username) {
  const url = `https://letterboxd.com/${encodeURIComponent(username)}/rss/`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Boxdletter/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${username}: HTTP ${res.status}`);
  return parseFeed(await res.text());
}

module.exports = { parseFeed, fetchFeed };
