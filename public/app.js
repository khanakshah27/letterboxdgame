const $ = (id) => document.getElementById(id);
// indexed by the number of hints used
const POINTS = { solved: [10, 8, 5], gaveUp: 0 };
const MAX_GUESSES = 3;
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
const remember = (key, value) => localStorage.setItem(`boxdletter:${key}`, JSON.stringify(value));

function recall(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(`boxdletter:${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
}
let mode = 'daily';
let current = null;
let hints = 0;
let wrong = 0;
let busy = false;
let genre = '';
let day = null; // { date, rounds, scores }
let endless = recall('unlimited', { score: 0, played: 0, seen: [] });
function watchedLabel({ watched, rewatch }) {
  if (!watched) return '';
  // dates have no time, so format in UTC to avoid slipping a day
  const date = new Date(watched).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  return `${rewatch ? 'Rewatched' : 'Watched'} on ${date}`;
}

// without this, reloading the page would give three fresh guesses
function saveTurn() {
  if (mode === 'daily') remember(`turn:${day.date}`, { id: current.id, wrong, hinted: hints });
}

function guessesLeft() {
  const left = MAX_GUESSES - wrong;
  return `${left} ${left === 1 ? 'guess' : 'guesses'} left`;
}

// free hosting sleeps when idle, so the first request can be slow or fail
async function loadDaily(attempts = 4) {
  const slow = setTimeout(() => {
    $('feedback').textContent = 'Waking the server, this can take a minute…';
  }, 3000);
  try {
    for (let left = attempts; ; left--) {
      try {
        return await call('/api/daily');
      } catch (err) {
        if (left <= 1) throw new Error('Could not load today’s movies. Please reload.');
        await new Promise((done) => setTimeout(done, 5000));
      }
    }
  } finally {
    clearTimeout(slow);
  }
}

function stars(rating) {
  if (!rating) return '';
  return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
}
// finished days only; a half-played day does not count yet
function history() {
  const days = {};
  for (const key of Object.keys(localStorage)) {
    const date = key.match(/^boxdletter:daily:(\d{4}-\d{2}-\d{2})$/)?.[1];
    const scores = date && recall(`daily:${date}`, []);
    if (date && scores.length >= day.rounds.length) days[date] = scores;
  }
  return days;
}
function showStatus() {
  const { streak } = summarise(history(), day.date);
  $('streak').textContent = streak ? `🔥 ${streak}` : '';
  $('streak').title = `${streak}-day streak`;
  if (mode === 'daily') {
    const done = day.scores.length;
    $('progress').textContent = `Movie ${Math.min(done + 1, day.rounds.length)} of ${day.rounds.length}`;
    $('score').textContent = `${day.scores.reduce((a, b) => a + b, 0)} pts`;
  } else {
    $('progress').textContent = `${endless.played} played`;
    $('score').textContent = `${endless.score} pts`;
  }
}
function setPlaying(playing) {
  $('guess-form').hidden = !playing;
  document.querySelector('.actions').hidden = !playing;
  $('result').hidden = playing;
}
// what is being guessed
const noun = () => (mode === 'unlimited' && genre === 'tv' ? 'show' : 'movie');
function showQuestion(question) {
  current = question;
  $('poster').removeAttribute('src');
  const turn = mode === 'daily' ? recall(`turn:${day.date}`, null) : null;
  const resumed = turn?.id === question.id;
  wrong = resumed ? turn.wrong : 0;
  hints = 0;
  $('summary').hidden = true;
  document.querySelector('.card').hidden = false;
  $('review').textContent = question.text;
  $('author').textContent = `Review by ${question.author}`;
  $('stars').textContent = stars(question.rating);
  $('like').hidden = !question.liked;
  $('watched').textContent = watchedLabel(question);
  $('watched').hidden = !question.watched;
  $('hint').hidden = true;
  $('hint-poster').hidden = true;
  $('hint-poster').removeAttribute('src');
  showHintButton();
  closeSuggestions($('guess'));
  $('feedback').textContent = guessesLeft();
  $('guess').value = '';
  $('guess').placeholder = `Which ${noun()} is this?`;
  setPlaying(true);
  showStatus();
  const used = resumed ? Number(turn.hinted) : 0;
  if (used) {
    hints = used; // set now so a quick guess still scores as hinted
    showHints(used).catch((err) => { $('feedback').textContent = err.message; });
  }
  $('guess').focus();
}
function finish(points, answer) {
  if (mode === 'daily') {
    day.scores.push(points);
    remember(`daily:${day.date}`, day.scores);
  } else {
    endless.score += points;
    endless.played += 1;
    endless.seen = [...endless.seen, current.id].slice(-2000);
    remember('unlimited', endless);
  }
  showStatus();
  // the bar would otherwise already point at the next movie
  if (mode === 'daily') $('progress').textContent = `Movie ${day.scores.length} of ${day.rounds.length}`;
  setPlaying(false);
  $('answer').textContent = `${answer.title} (${answer.year})`;
  $('answer-link').href = answer.link;
  const poster = $('poster');
  poster.hidden = !answer.poster;
  poster.alt = `Poster for ${answer.title}`;
  poster.onerror = () => { poster.hidden = true; };
  if (answer.poster) poster.src = answer.poster;
  $('feedback').textContent = points ? `Correct! +${points} points` : 'No points this time.';
  $('next-btn').textContent = mode === 'daily' && day.scores.length === day.rounds.length ? 'See results' : `Next ${noun()}`;
  $('next-btn').focus();
}
function showSummary() {
  const total = day.scores.reduce((a, b) => a + b, 0);
  const marks = { 10: '🟩', 8: '🟧', 5: '🟨', [POINTS.gaveUp]: '⬛' };
  document.querySelector('.card').hidden = true;
  setPlaying(false);
  $('result').hidden = true;
  $('summary').hidden = false;
  $('feedback').textContent = '';
  $('total').textContent = `${total} / ${day.rounds.length * POINTS.solved[0]}`;
  const stats = summarise(history(), day.date);
  for (const name of ['played', 'streak', 'best', 'average']) $(`stat-${name}`).textContent = stats[name];
  startCountdown();
  $('breakdown').textContent = day.scores.map((s) => marks[s]).join('');
  $('progress').textContent = day.date;
}
function showPicker(picking) {
  $('genre-picker').hidden = !picking;
  $('play').hidden = picking;
  $('genre-status').textContent = '';
}
async function pickGenre(tile) {
  genre = tile.dataset.genre;
  $('genre-status').textContent = 'Finding a review…';
  let question;
  try {
    question = await call('/api/random', { seen: endless.seen, genre });
  } catch (err) {
    $('genre-status').textContent = err.message || 'Something went wrong.';
    return;
  }
  showPicker(false); // before the question, so the guess box can take focus
  $('genre-bar').hidden = false;
  $('genre-name').textContent = tile.querySelector('strong').textContent;
  showQuestion(question);
}
async function next() {
  if (mode === 'daily') {
    if (day.scores.length >= day.rounds.length) return showSummary();
    return showQuestion(day.rounds[day.scores.length]);
  }
  $('feedback').textContent = 'Finding a review…';
  showQuestion(await call('/api/random', { seen: endless.seen, genre }));
}
async function start(newMode) {
  mode = newMode;
  $('solo').hidden = false;
  $('room').hidden = true;
  $('tab-room').classList.remove('active');
  $('tab-daily').classList.toggle('active', mode === 'daily');
  $('tab-unlimited').classList.toggle('active', mode === 'unlimited');
  closeSuggestions($('guess'));
  $('genre-bar').hidden = true;
  showPicker(mode === 'unlimited');
  if (mode === 'unlimited') return; // play starts once a genre is picked
  if (mode === 'daily') {
    const data = await loadDaily();
    day = { ...data, deadline: Date.now() + data.nextIn, scores: recall(`daily:${data.date}`, []) };
  }
  await next();
}
async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch (err) {
    $('feedback').textContent = err.message || 'Something went wrong.';
  } finally {
    busy = false;
  }
}
$('guess-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const guess = $('guess').value.trim();
    if (!guess) return;
    if (wrong < MAX_GUESSES) {
      const { correct, answer } = await call('/api/guess', { id: current.id, guess });
      if (correct) return finish(POINTS.solved[hints], answer);
      wrong += 1;
      saveTurn();
    }
    if (wrong >= MAX_GUESSES) return giveUp('Out of guesses. No points this time.');
    $('feedback').textContent = `Not that one. ${guessesLeft()}.`;
    $('guess').select();
  });
});
function showHintButton() {
  $('hint-btn').textContent = hints ? 'Show blurred poster (5 pts)' : 'Show year (8 pts)';
  $('hint-btn').disabled = hints >= 2;
}

async function showHints(level) {
  const id = current.id;
  const { year } = await call('/api/hint', { id });
  const { poster } = level > 1 ? await call('/api/hint', { id, level: 2 }) : {};
  if (current.id !== id) return; // the player has moved on
  hints = level;
  saveTurn();
  $('hint').textContent = `Released in ${year}`;
  $('hint').hidden = false;
  if (poster) {
    $('hint-poster').src = poster;
    $('hint-poster').hidden = false;
  } else if (level > 1) {
    $('hint').textContent += ' · no poster for this one';
  }
  showHintButton();
}

$('hint-btn').addEventListener('click', () => run(() => showHints(hints + 1)));
async function giveUp(message) {
  const { answer } = await call('/api/giveup', { id: current.id });
  finish(POINTS.gaveUp, answer);
  if (message) $('feedback').textContent = message;
}

$('giveup-btn').addEventListener('click', () => run(() => giveUp()));
function shareText() {
  const { streak } = summarise(history(), day.date);
  return [
    `Boxdletter ${day.date}`,
    `${$('breakdown').textContent} ${$('total').textContent}`,
    streak > 1 ? `🔥 ${streak}-day streak` : null,
    location.origin,
  ].filter(Boolean).join('\n');
}

$('share-btn').addEventListener('click', () => run(async () => {
  const text = shareText();
  // the share sheet is handy on phones, the clipboard everywhere else
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
    } catch (err) {
      if (err.name !== 'AbortError') throw err;
    }
    return;
  }
  await navigator.clipboard.writeText(text);
  $('feedback').textContent = 'Copied!';
}));

let ticking;
function startCountdown() {
  const tick = () => {
    const left = Math.max(0, Math.floor((day.deadline - Date.now()) / 1000));
    const pad = (n) => String(n).padStart(2, '0');
    $('countdown').textContent = left
      ? `Next set in ${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`
      : 'A new set is ready. Reload to play.';
  };
  clearInterval(ticking);
  ticking = setInterval(tick, 1000);
  tick();
}
$('next-btn').addEventListener('click', () => run(next));
$('tab-daily').addEventListener('click', () => run(() => start('daily')));
$('tab-unlimited').addEventListener('click', () => run(() => start('unlimited')));
setUpSuggestions($('guess'));
for (const tile of document.querySelectorAll('.genre')) {
  tile.addEventListener('click', () => run(() => pickGenre(tile)));
}
$('genre-back').addEventListener('click', () => run(() => start('unlimited')));
// an invite link opens the room instead
if (!new URLSearchParams(location.search).has('room')) run(() => start('daily'));
