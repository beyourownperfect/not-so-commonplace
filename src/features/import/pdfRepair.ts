import type { Card } from '../../db/schema';
import { computeFingerprint } from '../../lib/text';
import type { ExtractedHighlight } from './pdfExtractor';

export interface CardRepair {
  id: string;
  /** Text the card must still have when the repair is written; otherwise it is skipped. */
  previousText: string;
  text: string;
  fingerprint: string;
  locator: Card['locator'];
}

export interface PdfImportPlan {
  /** Highlights with no matching card. */
  fresh: { highlight: ExtractedHighlight; fingerprint: string }[];
  /** Untouched cards whose text or position was read less precisely by an older version. */
  repairs: CardRepair[];
  /** Untouched, unsorted cards that only repeat words held by a longer highlight. */
  repeats: { id: string; previousText: string }[];
}

type Positioned = { page?: number; quadPoints?: number[] };

function positionKey({ page, quadPoints }: Positioned): string | null {
  if (!page || !quadPoints || quadPoints.length < 8) return null;
  return `${page}|${quadPoints.map((n) => Math.round(n)).join(',')}`;
}

/** Where older versions would have placed this highlight: one box around the whole annotation. */
function outlineKey(h: ExtractedHighlight): string | null {
  return positionKey({ page: h.page, quadPoints: h.rect });
}

function lettersOnly(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
}

/** Guard against a wrong match: the heart of the new text must already be in the old card. */
function sharesCore(oldText: string, newText: string): boolean {
  const letters = lettersOnly(newText);
  const quarter = Math.floor(letters.length / 4);
  return letters.length > 0 && lettersOnly(oldText).includes(letters.slice(quarter, letters.length - quarter));
}

/**
 * Find highlights made twice: words that sit inside another highlight covering the same place.
 * Maps each repeat to the highlight that holds its words. `isStored` marks highlights that already
 * have a card, so of two identical highlights the one already in the vault is the one that stays.
 */
function findRepeats(
  highlights: ExtractedHighlight[],
  isStored: (h: ExtractedHighlight) => boolean,
): Map<ExtractedHighlight, ExtractedHighlight> {
  const info = highlights.map((h) => {
    const ys = h.quadPoints.filter((_, i) => i % 2 === 1);
    return { h, letters: lettersOnly(h.text), low: Math.min(...ys), high: Math.max(...ys) };
  });
  // Longest first, so every repeat points at a highlight that itself stays
  info.sort(
    (a, b) => b.letters.length - a.letters.length || Number(isStored(b.h)) - Number(isStored(a.h)),
  );
  const repeats = new Map<ExtractedHighlight, ExtractedHighlight>();
  const staying: typeof info = [];
  for (const item of info) {
    const cover = staying.find(
      (s) =>
        s.h.page === item.h.page &&
        item.letters.length > 0 &&
        s.letters.includes(item.letters) &&
        item.low >= s.low - 4 &&
        item.high <= s.high + 4 &&
        // A repeat that carries its own note stays, so no note is ever lost
        (!item.h.note || item.h.note === s.h.note),
    );
    if (cover) repeats.set(item.h, cover.h);
    else staying.push(item);
  }
  return repeats;
}

/**
 * Find the book a PDF was imported into before by comparing highlight positions, so re-importing
 * under a different title or author cannot create a second copy of every card.
 */
export function findBookIdByPositions(
  highlights: ExtractedHighlight[],
  cards: Card[],
): string | null {
  const keys = new Set(highlights.flatMap((h) => [positionKey(h), outlineKey(h)]));
  const hits = new Map<string, number>();
  for (const card of cards) {
    if (card.locator.type !== 'pdf') continue;
    const key = positionKey(card.locator);
    if (key && keys.has(key)) hits.set(card.bookId, (hits.get(card.bookId) ?? 0) + 1);
  }
  const best = [...hits.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 3) return null;
  const cardsInBook = cards.filter((c) => c.bookId === best[0] && c.locator.type === 'pdf').length;
  return best[1] >= Math.min(cardsInBook, highlights.length) / 2 ? best[0] : null;
}

/**
 * Decide what a PDF import should add and what it should repair.
 *
 * Each highlight is paired with at most one existing card, by exact position first and by the
 * older whole-box position second. A paired highlight is never added again. A card is changed only
 * if the reader has not edited its wording and it is not in the trash.
 */
export async function planPdfImport(
  book: { id: string; title: string },
  highlights: ExtractedHighlight[],
  cards: Card[],
): Promise<PdfImportPlan> {
  const byPosition = new Map<string, Card[]>();
  for (const card of cards) {
    if (card.bookId !== book.id || card.locator.type !== 'pdf') continue;
    const key = positionKey(card.locator);
    if (key) byPosition.set(key, [...(byPosition.get(key) ?? []), card]);
  }

  // The fingerprint was taken at import, so a mismatch means the reader edited the wording
  const pristine = new Set<string>();
  for (const list of byPosition.values()) {
    for (const card of list) {
      const fingerprint = await computeFingerprint(book.title, card.text);
      if (fingerprint === card.fingerprint) pristine.add(card.id);
    }
  }

  const paired = new Map<ExtractedHighlight, Card>();
  const used = new Set<string>();
  const pair = (h: ExtractedHighlight, key: string | null, matches: (card: Card) => boolean) => {
    if (paired.has(h) || !key) return;
    const card = byPosition.get(key)?.find((c) => !used.has(c.id) && matches(c));
    if (!card) return;
    paired.set(h, card);
    used.add(card.id);
  };
  // Several highlights can share one outline, so prefer the card that already has the same words
  for (const h of highlights) pair(h, positionKey(h), () => true);
  for (const h of highlights) pair(h, outlineKey(h), (c) => sharesCore(c.text, h.text));
  // An edited card may share no words with its highlight, but it still came from this place
  for (const h of highlights) pair(h, outlineKey(h), (c) => !pristine.has(c.id));

  const isLive = (h: ExtractedHighlight) => {
    const card = paired.get(h);
    return card !== undefined && card.status !== 'trash';
  };
  const repeatOf = findRepeats(highlights, isLive);
  const known = new Set(cards.map((c) => c.fingerprint));
  const plan: PdfImportPlan = { fresh: [], repairs: [], repeats: [] };
  const untouched = (card: Card) => card.status !== 'trash' && pristine.has(card.id);

  for (const [h, cover] of repeatOf) {
    const card = paired.get(h);
    // Only retire a card when the longer highlight's own card is there to replace it
    if (paired.has(cover) && !isLive(cover)) continue;
    if (!card || card.status !== 'inbox' || card.reflection || card.favorite) continue;
    if (card.themes.length === 0 && untouched(card)) {
      plan.repeats.push({ id: card.id, previousText: card.text });
    }
  }

  const unpaired: PdfImportPlan['fresh'] = [];
  for (const h of highlights) {
    if (repeatOf.has(h)) continue;
    const fingerprint = await computeFingerprint(book.title, h.text);
    const card = paired.get(h);
    if (!card) {
      unpaired.push({ highlight: h, fingerprint });
      continue;
    }
    known.add(fingerprint);
    const samePlace = positionKey(card.locator) === positionKey(h);
    if (card.text === h.text && samePlace) continue;
    if (!sharesCore(card.text, h.text) || !untouched(card)) continue;
    plan.repairs.push({
      id: card.id,
      previousText: card.text,
      text: h.text,
      fingerprint,
      locator: {
        ...card.locator,
        quadPoints: h.quadPoints,
        contextBefore: h.contextBefore,
        contextAfter: h.contextAfter,
      },
    });
  }

  for (const entry of unpaired) {
    if (known.has(entry.fingerprint)) continue;
    known.add(entry.fingerprint);
    plan.fresh.push(entry);
  }
  return plan;
}
