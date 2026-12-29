const simplify = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');

// titles arrive most popular first, and that order is kept within each group
function matches(titles, query, limit = 6) {
  const q = simplify(query);
  if (q.length < 2) return [];
  const starts = [];
  const contains = [];
  for (const title of titles) {
    const at = simplify(title).indexOf(q);
    if (at === 0) starts.push(title);
    else if (at > 0) contains.push(title);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

let titleList;
function loadTitles() {
  // either source may fail; guessing still works by typing
  const load = (url) => fetch(url).then((res) => (res.ok ? res.json() : [])).catch(() => []);
  titleList ??= Promise.all([load('films.json'), load('/api/titles')]).then(([films, recent]) => {
    const known = new Set(films.map(simplify));
    return [...films, ...recent.filter((t) => !known.has(simplify(t)))];
  });
  return titleList;
}

const listFor = (input) => document.getElementById(input.getAttribute('aria-controls'));

function setUpSuggestions(input) {
  const list = listFor(input);
  let titles = [];
  let active = -1;
  loadTitles().then((all) => { titles = all; });

  const choose = (title) => {
    input.value = title;
    closeSuggestions(input);
    input.focus();
  };

  const highlight = (index) => {
    active = index;
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === active));
    if (active >= 0) input.setAttribute('aria-activedescendant', list.children[active].id);
    else input.removeAttribute('aria-activedescendant');
  };

  input.addEventListener('input', () => {
    list.replaceChildren(...matches(titles, input.value).map((title, i) => {
      const li = document.createElement('li');
      li.id = `${list.id}-${i}`;
      li.role = 'option';
      li.textContent = title;
      // pointerdown would blur the input and close the list first
      li.addEventListener('pointerdown', (event) => event.preventDefault());
      li.addEventListener('click', () => choose(title));
      return li;
    }));
    list.hidden = !list.children.length;
    input.setAttribute('aria-expanded', !list.hidden);
    highlight(-1);
  });

  input.addEventListener('keydown', (event) => {
    if (list.hidden) return;
    const count = list.children.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      highlight(active < 0 && step < 0 ? count - 1 : (active + step + count) % count);
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(list.children[active].textContent);
    } else if (event.key === 'Escape') {
      closeSuggestions(input);
    }
  });

  input.addEventListener('blur', () => closeSuggestions(input));
  input.form.addEventListener('submit', () => closeSuggestions(input));
}

function closeSuggestions(input) {
  listFor(input).hidden = true;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

if (typeof module !== 'undefined') module.exports = { matches };
