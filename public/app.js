const $ = (id) => document.getElementById(id);
const POINTS = { clean: 10, hinted: 8, gaveUp: 0 };
async function call(route, body) {
  const options = body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
  const res = await fetch(route, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const remember = (key, value) => localStorage.setItem(`reelclue:${key}`, JSON.stringify(value));

function recall(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(`reelclue:${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
}
let mode = 'daily';
let current = null;
let hinted = false;
let busy = false;
let day = null; // { date, rounds, scores }
let endless = recall('unlimited', { score: 0, played: 0, seen: [] });
function stars(rating) {
  if (!rating) return '';
  return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
}
