import type { Card } from '../db/schema';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'not', 'but',
  'from', 'are', 'was', 'were', 'have', 'has', 'had', 'will', 'would', 'could',
  'should', 'into', 'than', 'then', 'when', 'what', 'who', 'more', 'most', 'only',
  'one', 'all', 'its', 'his', 'her', 'their', 'our', 'can', 'they', 'them', 'there',
  'been', 'being', 'about', 'after', 'before', 'never', 'upon', 'some', 'such', 'also',
  'each', 'very', 'just', 'like', 'life', 'live', 'made', 'make', 'much', 'many',
  'even', 'still', 'back', 'down', 'over', 'time', 'know', 'said', 'says', 'come',
  'came', 'went', 'goes', 'good', 'well', 'away', 'here', 'where', 'which', 'while',
  'because', 'through', 'again', 'always', 'every', 'thing', 'things', 'thought',
  'people', 'world', 'other', 'those', 'these', 'without', 'nothing', 'something',
]);

export function contentWords(text: string): Set<string> {
  const words = text
    .replace(/==([^=\n]+)==/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !STOP_WORDS.has(w));
  return new Set(words);
}

export interface EchoResult {
  card: Card;
  score: number;
  sharedThemes: string[];
  sharedWords: string[];
}

/**
 * Strict, high-signal cross-book Echoes finder.
 * Intentionally requires genuine shared distinctive words from a DIFFERENT book so cards
 * don't keep showing the same starter quotes just for sharing a broad theme tag.
 * Full semantic AI embeddings will replace this later.
 */
export function findEchoes(target: Card, allCards: Card[], limit = 3): EchoResult[] {
  const targetTokens = contentWords(`${target.text} ${target.reflection}`);
  if (targetTokens.size === 0) return [];
  const targetThemes = new Set(target.themes);

  const scored: EchoResult[] = [];

  for (const candidate of allCards) {
    if (candidate.id === target.id || candidate.status !== 'kept') continue;
    // Only surface genuine cross-book echoes (never echo the same book back as filler)
    if (candidate.bookId === target.bookId) continue;

    const candidateTokens = contentWords(`${candidate.text} ${candidate.reflection}`);
    const sharedWords: string[] = [];
    for (const w of candidateTokens) {
      if (targetTokens.has(w)) sharedWords.push(w);
    }

    // Require at least 2 meaningful shared words, or 1 rare shared word + a shared theme
    const sharedThemes = candidate.themes.filter((t) => targetThemes.has(t));
    if (sharedWords.length < 2 && !(sharedWords.length >= 1 && sharedThemes.length >= 1)) {
      continue;
    }

    const score = sharedWords.length * 2.0 + sharedThemes.length * 1.2;
    scored.push({ card: candidate, score, sharedThemes, sharedWords: sharedWords.slice(0, 4) });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
