(() => {
  const POLL_MS = 1500;
  let session = null; // { code, token }
  let state = null;
  let timer = null;
  let shownRound = '';

  try {
    session = JSON.parse(sessionStorage.getItem('boxdletter:room'));
  } catch {
    session = null;
  }

  // sessionStorage lets two tabs be two players, and survives a reload
  function keep(next) {
    session = next;
    if (next) sessionStorage.setItem('boxdletter:room', JSON.stringify(next));
    else sessionStorage.removeItem('boxdletter:room');
  }

  const say = (message) => { $('room-feedback').textContent = message; };

  async function send(action, body) {
    const res = await fetch(`/api/room/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...session, ...body }),
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
    return data;
  }

  function forget(message) {
    keep(null);
    state = null;
    clearTimeout(timer);
    render();
    say(message);
  }

  async function act(action, body) {
    try {
      const data = await send(action, body);
      if (session && data.state) {
        state = data.state;
        render();
      }
      return data;
    } catch (err) {
      // the room expired or the server restarted
      if (session && [403, 404].includes(err.status)) forget(err.message);
      else say(err.message || 'Something went wrong.');
      return null;
    }
  }

  async function poll() {
    clearTimeout(timer);
    if (!session || $('room').hidden) return;
    await act('state');
    clearTimeout(timer);
    if (session) timer = setTimeout(poll, POLL_MS);
  }

  function item(text, button) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = text;
    li.append(label);
    if (button) li.append(button);
    return li;
  }

  function renderPlayers() {
    const ranked = [...state.players];
    if (state.phase !== 'lobby') ranked.sort((a, b) => b.score - a.score);
    $('room-players').replaceChildren(...ranked.map((p) => {
      const notes = [p.id === state.you && 'you', p.id === state.host && 'host', p.away && 'away'].filter(Boolean);
      const li = item(`${p.done ? '✓ ' : ''}${p.name}${notes.length ? ` (${notes.join(', ')})` : ''}`);
      if (state.phase !== 'lobby') li.append(`${p.score} pts`);
      return li;
    }));
  }

  function renderLobby(isHost) {
    const count = state.movieCount;
    $('room-count').textContent = `${count} custom ${count === 1 ? 'movie' : 'movies'} added by the room`;
    const signature = JSON.stringify(state.yourMovies);
    // rebuilt only on change, so a click is never lost to a refresh
    if ($('room-mine').dataset.signature !== signature) {
      $('room-mine').dataset.signature = signature;
      $('room-mine').replaceChildren(...state.yourMovies.map((movie) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Remove';
        button.addEventListener('click', () => act('remove', { movieId: movie.id }));
        return item(movie.year ? `${movie.title} (${movie.year})` : movie.title, button);
      }));
    }
    $('room-host-controls').hidden = !isHost;
    $('room-waiting').hidden = isHost;
  }

  function renderRound(isHost) {
    const { round, phase } = state;
    const key = `${state.code}:${round.number}:${round.text}`;
    if (key !== shownRound) {
      shownRound = key;
      $('room-guess').value = '';
      closeSuggestions($('room-guess'));
      say('');
    }
    const reveal = phase === 'reveal';
    $('room-progress').textContent = `Movie ${round.number} of ${round.total}`;
    $('room-timer').textContent = reveal ? '' : `${Math.ceil(round.timeLeft / 1000)}s`;
    $('room-author').textContent = round.custom ? `Clue by ${round.author}` : `Review by ${round.author}`;
    $('room-text').textContent = round.text;
    $('room-year').textContent = round.year ? `Released in ${round.year}` : '';

    const guessing = !reveal && !round.done && !round.yours;
    $('room-guess-form').hidden = !guessing;
    $('room-guess-actions').hidden = !guessing;
    $('room-hint').hidden = !round.hasYear || Boolean(round.year);

    let status = `${round.guessesLeft} ${round.guessesLeft === 1 ? 'guess' : 'guesses'} left`;
    if (round.yours) status = 'This one is yours. Watch them sweat.';
    else if (round.done) status = round.points ? `Correct! +${round.points} points` : 'No points this time.';
    else if (reveal) status = 'Time is up.';
    $('room-status').textContent = status;

    $('room-answer').hidden = !reveal;
    if (reveal) {
      const { title, year, link, poster } = round.answer;
      $('room-title').textContent = year ? `${title} (${year})` : title;
      $('room-link').hidden = !link;
      if (link) $('room-link').href = link;
      $('room-poster').hidden = !poster;
      if (poster && $('room-poster').getAttribute('src') !== poster) $('room-poster').src = poster;
    }
    $('room-next').hidden = !isHost;
    $('room-next').textContent = !reveal ? 'End round now'
      : round.number === round.total ? 'See final scores' : 'Next movie';
  }

  function render() {
    const phase = state?.phase;
    $('room-entry').hidden = Boolean(state);
    $('room-inside').hidden = !state;
    if (!state) return;
    const isHost = state.host === state.you;
    $('room-code-shown').textContent = state.code;
    $('room-lobby').hidden = phase !== 'lobby';
    $('room-game').hidden = phase !== 'playing' && phase !== 'reveal';
    $('room-over').hidden = phase !== 'over';
    renderPlayers();
    if (phase === 'lobby') renderLobby(isHost);
    else if (phase === 'over') {
      const top = Math.max(...state.players.map((p) => p.score));
      const winners = state.players.filter((p) => p.score === top).map((p) => p.name);
      $('room-winner').textContent = top ? `🏆 ${winners.join(' and ')} ${winners.length > 1 ? 'tie' : 'wins'}!` : 'Nobody scored.';
      $('room-again').hidden = !isHost;
    } else renderRound(isHost);
  }

  function open() {
    $('solo').hidden = true;
    $('room').hidden = false;
    for (const tab of document.querySelectorAll('.tab')) tab.classList.toggle('active', tab.id === 'tab-room');
    render();
    poll();
  }

  async function enter(action) {
    const name = $('room-name').value.trim();
    const code = $('room-code').value.trim().toUpperCase();
    if (!name) return say('Enter your name.');
    if (action === 'join' && !code) return say('Enter a room code.');
    keep(null);
    say('Connecting…');
    const joined = await act(action, { name, code });
    if (!joined) return;
    keep(joined);
    say('');
    poll();
  }

  const onSubmit = (id, handler) => $(id).addEventListener('submit', (event) => {
    event.preventDefault();
    handler();
  });

  onSubmit('room-join-form', () => enter('join'));
  $('room-create').addEventListener('click', () => enter('create'));
  onSubmit('room-add-form', async () => {
    const button = $('room-add-form').querySelector('button');
    if (button.disabled) return;
    button.disabled = true; // a lookup can take a few seconds
    say($('room-clue').value.trim() ? '' : 'Finding a review…');
    const added = await act('add', {
      title: $('room-movie').value,
      year: $('room-movie-year').value,
      clue: $('room-clue').value,
    });
    button.disabled = false;
    if (!added) return;
    $('room-add-form').reset();
    say('Movie added.');
  });
  $('room-start').addEventListener('click', () => {
    say('');
    act('start', { randomCount: $('room-random').value });
  });
  onSubmit('room-guess-form', async () => {
    const guess = $('room-guess').value.trim();
    if (!guess) return;
    const result = await act('guess', { guess, number: state.round.number });
    if (!result) return;
    say(result.correct ? '' : 'Not that one.');
    $('room-guess').select();
  });
  $('room-hint').addEventListener('click', () => act('hint', { number: state.round.number }));
  $('room-pass').addEventListener('click', () => act('pass', { number: state.round.number }));
  $('room-next').addEventListener('click', () => act('next', { number: state.round.number }));
  $('room-again').addEventListener('click', () => act('again'));
  $('room-leave').addEventListener('click', async () => {
    await send('leave').catch(() => {}); // leaving should work even if the server is gone
    forget('');
  });
  $('room-invite').addEventListener('click', async () => {
    const link = `${location.origin}/?room=${state.code}`;
    try {
      await navigator.clipboard.writeText(link);
      say('Invite link copied!');
    } catch {
      say(link);
    }
  });
  $('tab-room').addEventListener('click', open);

  setUpSuggestions($('room-guess'));
  setUpSuggestions($('room-movie'));

  const invited = new URLSearchParams(location.search).get('room');
  if (invited) {
    $('room-code').value = invited.toUpperCase();
    if (session && session.code !== invited.toUpperCase()) keep(null);
    open();
  }
})();
