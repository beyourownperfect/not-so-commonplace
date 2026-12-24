import type { Card } from '../db/schema';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'not', 'but',
  'from', 'are', 'was', 'were', 'have', 'has', 'had', 'will', 'would', 'could',
  'should', 'into', 'than', 'then', 'when', 'what', 'who', 'more', 'most', 'only',
  'one', 'all', 'its', 'his', 'her', 'their', 'our', 'can', 'they', 'them', 'there',
  'been', 'being', 'about', 'after', 'before', 'never', 'upon', 'some', 'such', 'also',
  'each', 'very', 'just', 'like', 'life', 'live',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return new Set(words);
}

export interface EchoResult {
  card: Card;
  score: number;
  sharedThemes: string[];
  sharedWords: string[];
}

/**
 * Lightweight zero-API client-side "Echoes from other books" finder.
 * Combines shared themes (with extra weight for different books/authors)
 * and meaningful word overlap. Serves as the foundation for future semantic embeddings.
 */
export function findEchoes(target: Card, allCards: Card[], limit = 3): EchoResult[] {
  const targetTokens = tokenize(`${target.text} ${target.reflection}`);
  const targetThemes = new Set(target.themes);

  const scored: EchoResult[] = [];

  for (const candidate of allCards) {
    if (candidate.id === target.id || candidate.status !== 'kept') continue;

    const sharedThemes = candidate.themes.filter((t) => targetThemes.has(t));
    const candidateTokens = tokenize(`${candidate.text} ${candidate.reflection}`);
    const sharedWords: string[] = [];
    for (const w of candidateTokens) {
      if (targetTokens.has(w)) sharedWords.push(w);
    }

    if (sharedThemes.length === 0 && sharedWords.length === 0) continue;

    const crossBookBonus = candidate.bookId !== target.bookId ? 1.25 : 0.7;
    const score = (sharedThemes.length * 2.2 + sharedWords.length * 1.1) * crossBookBonus;

    scored.push({ card: candidate, score, sharedThemes, sharedWords: sharedWords.slice(0, 4) });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
