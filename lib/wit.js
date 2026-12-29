// Rough signals only: code cannot tell whether a joke lands.
const JOKES = [
  /\b(i|im|i'm|me|my|we|us|you|your)\b/i,
  /\b(pov|when|imagine|gone wrong|be like|girl|bro|bestie|literally|apparently|nobody|men|women|mom|dad|therapy|slay)\b/i,
  /\?/,
  /\b[A-Z]{3,}\b/,
  /["“][^"”]{3,}["”]/,
];
