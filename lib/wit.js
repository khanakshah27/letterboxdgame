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
