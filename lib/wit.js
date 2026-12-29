// Rough signals only: code cannot tell whether a joke lands.
const JOKES = [
  /\b(i|im|i'm|me|my|we|us|you|your)\b/i,
  /\b(pov|when|imagine|gone wrong|be like|girl|bro|bestie|literally|apparently|nobody|men|women|mom|dad|therapy|slay)\b/i,
  /\?/,
  /\b[A-Z]{3,}\b/,
  /["“][^"”]{3,}["”]/,
];

const ESSAY = /\b(performances?|cinematography|screenplay|direct(ed|or|ion)|filmmak\w+|narrative|script|cast|pacing|visuals?)\b/gi;
const BLAND = /^(i )?(really )?(loved?|liked?|enjoyed)\b|\b(so|really|very) (good|great|fun)\b|\b(great|good|fun|amazing|fantastic|lovely) (movie|film|watch)\b|\b(recommend|masterpiece|\d+\/10)\b/i;

const MAX_LENGTH = 220;
const WITTY = 3;

function witScore(text) {
  if (text.length > MAX_LENGTH || BLAND.test(text)) return 0;
  const brevity = text.length <= 120 ? 2 : 1;
  const jokes = JOKES.filter((pattern) => pattern.test(text)).length;
  const essay = (text.match(ESSAY) ?? []).length;
  return Math.max(0, brevity + jokes - 2 * essay);
}

const isWitty = (review) => witScore(review.text) >= WITTY;

module.exports = { witScore, isWitty };
