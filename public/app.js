const $ = (id) => document.getElementById(id);
const POINTS = { clean: 10, hinted: 8, gaveUp: 0 };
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
let hinted = false;
let wrong = 0;
let busy = false;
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
  if (mode === 'daily') remember(`turn:${day.date}`, { id: current.id, wrong, hinted });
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
function showStatus() {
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
function showQuestion(question) {
  current = question;
  $('poster').removeAttribute('src');
  const turn = mode === 'daily' ? recall(`turn:${day.date}`, null) : null;
  const resumed = turn?.id === question.id;
  wrong = resumed ? turn.wrong : 0;
  hinted = false;
  $('summary').hidden = true;
  document.querySelector('.card').hidden = false;
  $('review').textContent = question.text;
  $('author').textContent = `Review by ${question.author}`;
  $('stars').textContent = stars(question.rating);
  $('like').hidden = !question.liked;
  $('watched').textContent = watchedLabel(question);
  $('watched').hidden = !question.watched;
  $('hint').hidden = true;
  $('hint-btn').disabled = false;
  $('feedback').textContent = guessesLeft();
  $('guess').value = '';
  setPlaying(true);
  showStatus();
  if (resumed && turn.hinted) {
    hinted = true; // set now so a quick guess still scores as hinted
    showHint().catch((err) => { $('feedback').textContent = err.message; });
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
  $('next-btn').textContent = mode === 'daily' && day.scores.length === day.rounds.length ? 'See results' : 'Next movie';
  $('next-btn').focus();
}
function showSummary() {
  const total = day.scores.reduce((a, b) => a + b, 0);
  const marks = { [POINTS.clean]: '🟩', [POINTS.hinted]: '🟧', [POINTS.gaveUp]: '⬛' };
  document.querySelector('.card').hidden = true;
  setPlaying(false);
  $('result').hidden = true;
  $('summary').hidden = false;
  $('feedback').textContent = 'Come back tomorrow for a new set.';
  $('total').textContent = `${total} / ${day.rounds.length * POINTS.clean}`;
  $('breakdown').textContent = day.scores.map((s) => marks[s]).join('');
  $('progress').textContent = day.date;
}
async function next() {
  if (mode === 'daily') {
    if (day.scores.length >= day.rounds.length) return showSummary();
    return showQuestion(day.rounds[day.scores.length]);
  }
  showQuestion(await call('/api/random', { seen: endless.seen }));
}
async function start(newMode) {
  mode = newMode;
  $('tab-daily').classList.toggle('active', mode === 'daily');
  $('tab-unlimited').classList.toggle('active', mode === 'unlimited');
  if (mode === 'daily') {
    const data = await call('/api/daily');
    day = { ...data, scores: recall(`daily:${data.date}`, []) };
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
      if (correct) return finish(hinted ? POINTS.hinted : POINTS.clean, answer);
      wrong += 1;
      saveTurn();
    }
    if (wrong >= MAX_GUESSES) return giveUp('Out of guesses. No points this time.');
    $('feedback').textContent = `Not that one. ${guessesLeft()}.`;
    $('guess').select();
  });
});
async function showHint() {
  const { year } = await call('/api/hint', { id: current.id });
  hinted = true;
  saveTurn();
  $('hint').textContent = `Released in ${year}`;
  $('hint').hidden = false;
  $('hint-btn').disabled = true;
}

$('hint-btn').addEventListener('click', () => run(showHint));
async function giveUp(message) {
  const { answer } = await call('/api/giveup', { id: current.id });
  finish(POINTS.gaveUp, answer);
  if (message) $('feedback').textContent = message;
}

$('giveup-btn').addEventListener('click', () => run(() => giveUp()));
$('share-btn').addEventListener('click', () => run(async () => {
  await navigator.clipboard.writeText(`Boxdletter ${day.date}\n${$('breakdown').textContent} ${$('total').textContent}`);
  $('feedback').textContent = 'Copied!';
}));
$('next-btn').addEventListener('click', () => run(next));
$('tab-daily').addEventListener('click', () => run(() => start('daily')));
$('tab-unlimited').addEventListener('click', () => run(() => start('unlimited')));
run(() => start('daily'));
