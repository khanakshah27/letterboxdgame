// Finds a review for one film: from the pool if possible, else its Letterboxd page.
const { decodeEntities, htmlToText, excerpt, normalise } = require('./text');
const { isWitty } = require('./wit');

const slugify = (title) => title
  .normalize('NFKD')
  .replace(/\p{M}/gu, '')
  .toLowerCase()
  .replace(/['’.]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

// addresses to try; Letterboxd adds the year only when titles clash, and
// usually drops "&" rather than spelling it out
function slugs(title, year) {
  const names = [...new Set([slugify(title), slugify(title.replace(/&/g, ' and '))])].filter(Boolean);
  return names.flatMap((slug) => (year ? [`${slug}-${year}`, slug] : [slug]));
}

// returns null unless the page really is the film that was asked for
function parsePage(html, title, year) {
  const heading = decodeEntities(html.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '');
  const [, name, released] = heading.match(/^(.*) \((\d{4})\)$/) ?? [];
  if (!name || normalise(name) !== normalise(title)) return null;
  if (year && Number(released) !== year) return null;

  const poster = html.match(/"image":"(https:[^"]+)"/)?.[1] ?? null;
  const reviews = html.split('class="attribution-block').slice(1).flatMap((block) => {
    const author = block.match(/class="displayname">([^<]+)</)?.[1];
    const link = block.match(/href="(\/[\w-]+\/film\/[^"]+)"/)?.[1];
    const body = block.match(/class="[^"]*js-review-body[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!author || !body || block.includes('js-spoiler-container')) return [];
    const text = htmlToText(body);
    if (text.length < 15) return [];
    return {
      title: name,
      year: Number(released),
      text: excerpt(text),
      author: decodeEntities(author),
      link: link ? `https://letterboxd.com${link}` : null,
      poster,
    };
  });
  return reviews.length ? reviews : null;
}

const choose = (reviews) => {
  const witty = reviews.filter(isWitty);
  const from = witty.length ? witty : reviews;
  return from[Math.floor(Math.random() * from.length)];
};

// every usable review on the film's page, or null if there is no such film
async function fetchFilmReviews(title, year, get = fetch) {
  for (const slug of slugs(title, year)) {
    const res = await get(`https://letterboxd.com/film/${slug}/`, {
      headers: { 'User-Agent': 'Boxdletter/1.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${slug}`);
    const reviews = parsePage(await res.text(), title, year);
    if (reviews) return reviews;
  }
  return null;
}

const inPool = (title, year, pool) => pool.all().filter(
  (r) => normalise(r.title) === normalise(title) && (!year || r.year === year),
);

async function findFilmReview(title, year, pool, get = fetch) {
  const known = inPool(title, year, pool);
  if (known.length) return choose(known);
  const reviews = await fetchFilmReviews(title, year, get);
  return reviews && choose(reviews);
}

module.exports = { slugs, parsePage, choose, inPool, fetchFilmReviews, findFilmReview };
