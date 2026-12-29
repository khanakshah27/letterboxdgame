// days are "YYYY-MM-DD"; counting in UTC keeps clock changes out of it
const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86400000;

function summarise(history, today) {
  const days = Object.keys(history).sort();
  let run = 0;
  let best = 0;
  let total = 0;
  let last = null;
  for (const date of days) {
    run = last !== null && dayNumber(date) - last === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    last = dayNumber(date);
    total += history[date].reduce((a, b) => a + b, 0);
  }
  // yesterday's streak is still alive until today ends
  const streak = last !== null && dayNumber(today) - last <= 1 ? run : 0;
  return { played: days.length, streak, best, average: days.length ? Math.round(total / days.length) : 0 };
}

if (typeof module !== 'undefined') module.exports = { summarise };
