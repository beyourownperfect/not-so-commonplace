import type { Book, Card, TabletopBoard, Theme } from '../db/schema';
import { contentWords } from './echoes';

/** Cards that shipped with older versions of the app. Nobody collected them. */
export const isStarterCard = (c: Card) => c.id.startsWith('card_seed_');

/** A card the reader wrote alone, with no book behind it. */
export const isOwnThought = (c: Card) => c.bookTitle === OWN_BOOK.bookTitle && c.author === OWN_BOOK.author;

/** Where cards without a book are kept. */
export const OWN_BOOK = { bookTitle: 'Personal Notes', author: 'Me' };

const STARTER_BOOKS = new Set(['book_meditations', 'book_walden', 'book_letters_stoic']);

/** Books worth a place on the shelf: a starter book leaves with its last quote. */
export function shelfBooks(books: Book[], cards: Card[]): Book[] {
  return books.filter(
    (b) => !STARTER_BOOKS.has(b.id) || cards.some((c) => c.bookId === b.id && c.status !== 'trash'),
  );
}

export function visibleCards(cards: Card[], books: Book[]): Card[] {
  const hidden = new Set(books.filter((b) => b.hidden).map((b) => b.id));
  return cards.filter((c) => c.status !== 'trash' && !hidden.has(c.bookId));
}

export interface Progress {
  empty: boolean;
  waiting: Card[];
  filed: Card[];
  /** The theme with the most of your own filed quotes, once it has three. */
  readyTheme: Theme | null;
}

/** Where the reader has got to, worked out from the vault each time and never stored. */
export function readProgress(cards: Card[], books: Book[], themes: Theme[]): Progress {
  const own = visibleCards(cards, books).filter((c) => !isStarterCard(c));
  const waiting = own.filter((c) => c.status === 'inbox');
  const filed = own.filter((c) => c.status === 'kept');
  const best = themesByCount(themes, filed)[0];
  return {
    empty: own.length === 0,
    waiting,
    filed,
    readyTheme: best && best.count >= 3 ? best.theme : null,
  };
}

export function themesByCount(themes: Theme[], filed: Card[]): { theme: Theme; count: number }[] {
  return themes
    .map((theme) => ({ theme, count: filed.filter((c) => c.themes.includes(theme.id)).length }))
    .sort((a, b) => b.count - a.count || a.theme.name.localeCompare(b.theme.name));
}

/** The same quote all day, a different one tomorrow. */
export function quoteOfTheDay(filed: Card[], today = new Date()): Card | null {
  if (filed.length === 0) return null;
  const day = Math.floor((today.getTime() - today.getTimezoneOffset() * 60_000) / 86_400_000);
  const sorted = [...filed].sort((a, b) => a.id.localeCompare(b.id));
  return sorted[day % sorted.length];
}

export function inReadingOrder(a: Card, b: Card): number {
  const last = Number.MAX_SAFE_INTEGER;
  if (a.bookId !== b.bookId) return a.bookTitle.localeCompare(b.bookTitle);
  return (
    (a.locator.page ?? last) - (b.locator.page ?? last) ||
    (a.locator.chapterIndex ?? last) - (b.locator.chapterIndex ?? last) ||
    (a.locator.paragraphIndex ?? last) - (b.locator.paragraphIndex ?? last) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

/** Quotes outside a theme that use the theme's name or share its words. */
export function suggestForTheme(theme: Theme, cards: Card[], limit = 3): Card[] {
  const names = contentWords(theme.name);
  const vocabulary = new Set<string>();
  for (const c of cards) {
    if (!c.themes.includes(theme.id)) continue;
    for (const w of contentWords(`${c.text} ${c.reflection}`)) vocabulary.add(w);
  }
  return cards
    .filter((c) => !c.themes.includes(theme.id))
    .map((card) => {
      const words = [...contentWords(card.text)];
      const named = words.some((w) => [...names].some((n) => w.slice(0, 5) === n.slice(0, 5)));
      const shared = words.filter((w) => vocabulary.has(w)).length;
      return { card, score: (named ? 4 : 0) + shared };
    })
    .filter((s) => s.score >= 3)
    .sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id))
    .slice(0, limit)
    .map((s) => s.card);
}

/** Pairs of cards the reader joined on a Tabletop with a thought of their own. */
export function bridgedPairs(boards: TabletopBoard[]): { from: string; to: string; note: string }[] {
  return boards.flatMap((b) => {
    const items = [...b.items].sort((x, y) => x.order - y.order);
    return items.slice(0, -1).flatMap((item, i) =>
      item.bridgeNote.trim()
        ? [{ from: item.cardId, to: items[i + 1].cardId, note: item.bridgeNote.trim() }]
        : [],
    );
  });
}

/** What imports store when a file names no author. Kept as stored, never shown. */
const NO_AUTHOR = new Set(['Unknown Author', 'Clipped']);

/** "Surname,First", as many e-books store it, shown the way it is said. Display only. */
export function authorName(author: string): string {
  if (NO_AUTHOR.has(author.trim())) return '';
  const m = /^([^,]+),([^,\s][^,]*)$/.exec(author);
  return m ? `${m[2]} ${m[1]}` : author;
}

export function sourceLine(c: Card, opts: { book?: boolean } = {}): string {
  const where = c.locator.page ? `page ${c.locator.page}` : c.locator.chapter ?? '';
  const source = opts.book === false ? [] : [authorName(c.author), c.bookTitle];
  return [...source, where].filter(Boolean).join(', ');
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
