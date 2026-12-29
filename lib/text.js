const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
    if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? whole;
    const hex = code[1] === 'x' || code[1] === 'X';
    const n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  });
}

function htmlToText(html) {
  const text = html
    .replace(/<img[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text).replace(/\n{3,}/g, '\n\n').trim();
}

function excerpt(text, max = 600) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (stop > max / 2) return cut.slice(0, stop + 1) + ' …';
  return cut.slice(0, cut.lastIndexOf(' ')) + ' …';
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function redact(text, title) {
  const names = [title];
  const stem = title.split(':')[0].trim();
  if (stem !== title && stem.length > 3) names.push(stem);
  const bare = title.replace(/^(the|a|an)\s+/i, '');
  if (bare !== title && bare.length > 3) names.push(bare);

  return names.reduce((out, name) => {
    const body = name.split(/\s+/).map(escapeRegExp).join('[\\s\\-]+');
    // very short titles such as "Up" or "Her" only match with their capital letter
    const flags = name.length <= 3 ? 'gu' : 'giu';
    return out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, flags), '█████');
  }, text);
}

const ROMAN = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };

function normalise(title) {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((word) => ROMAN[word] ?? word)
    .join(' ')
    .replace(/^(the|a|an) /, '')
    .replace(/ /g, '');
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, swap);
    }
    row = next;
  }
  return row[b.length];
}

function isMatch(guess, title) {
  const g = normalise(guess);
  const t = normalise(title);
  if (!g) return false;
  if (g === t) return true;
  const digits = (s) => s.replace(/\D/g, '');
  if (digits(g) !== digits(t)) return false;
  const allowed = t.length >= 10 ? 2 : t.length >= 5 ? 1 : 0;
  return distance(g, t) <= allowed;
}

module.exports = { decodeEntities, htmlToText, excerpt, redact, normalise, distance, isMatch };
