import { cuss } from "../data/cuss/pt.js";

export const normalizePhrase = text => String(text || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Alguns termos do cuss/pt também descrevem animais, objetos ou partes do corpo.
const contextual = new Set(["bagos", "besta", "burra", "cachorra", "cassete", "frango", "macaca", "pica"]);
const local = [
  "fdp", "filho duma puta", "filha duma puta", "filho de uma puta",
  "pqp", "vsf", "vtnc", "tnc", "krl", "crlh", "pnc", "tmnc", "arrombados",
  "putaria", "pau no cu", "vai se foder", "vai se fuder", "vai tomar no cu",
  "vai tomar no seu cu", "vai pra puta que pariu", "puta merda", "foda-se",
  "piranha", "gozou", "goza", "gozei", "gozada", "mijou", "mija", "só mija",
  "peito", "peitos", "peitão", "minha chibata", "bota tu pra mama",
];

export const defaultTerms = [...new Set([
  ...Object.entries(cuss).filter(([word, rating]) => rating === 2 && !contextual.has(word))
    .map(([word]) => word.toLowerCase()),
  ...local,
])];

const normalizedDefaults = defaultTerms.map(word => [word, normalizePhrase(word)]);
const contextualTerms = Object.keys(cuss).filter(word => cuss[word] < 2 || contextual.has(word))
  .map(normalizePhrase);

export function findProfanity(text, extra = []) {
  const phrase = " " + normalizePhrase(text) + " ";
  for (const [word, normalized] of normalizedDefaults) {
    if (phrase.includes(" " + normalized + " ")) return word;
  }
  for (const word of extra) {
    const normalized = normalizePhrase(word);
    if (normalized && phrase.includes(" " + normalized + " ")) return word;
  }
  return contextualTerms.find(term =>
    phrase === " seu " + term + " " || phrase === " sua " + term + " "
    || phrase.includes(" voce e um " + term + " ") || phrase.includes(" voce e uma " + term + " ")
  ) || null;
}
