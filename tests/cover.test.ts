import { describe, expect, it } from 'vitest';
import {
  type Book,
  type Card,
  type TabletopBoard,
  type Theme,
  type VaultExport,
} from '../src/db/schema';
import { buildGraph, endId } from '../src/features/graph/graphData';
import { deskForm, editDraft, filingPatch } from '../src/features/sorting-desk/deskDrafts';
import { mergeVaults } from '../src/features/sync/merge';
import { formatRoute, parseRoute, type Route } from '../src/lib/route';
import { authorName, bridgedPairs, quoteOfTheDay, readProgress, shelfBooks, sourceLine, suggestForTheme } from '../src/lib/vault';

const at = '2026-01-01T00:00:00.000Z';

const book = (id: string, patch: Partial<Book> = {}): Book => ({
  id,
  title: `Book ${id}`,
  author: 'A. Writer',
  format: 'manual',
  hasLocalFile: false,
  coverColor: 'cream',
  addedAt: at,
  updatedAt: at,
  ...patch,
});

const theme = (id: string, name: string): Theme => ({ id, name, stockColor: 'cream', createdAt: at, updatedAt: at });

const card = (id: string, patch: Partial<Card> = {}): Card => ({
  id,
  fingerprint: id,
  bookId: 'b1',
  bookTitle: 'Book b1',
  author: 'A. Writer',
  text: `Words of ${id}`,
  kind: 'quote',
  themes: [],
  stockColor: 'cream',
  reflection: '',
  locator: { type: 'manual' },
  status: 'inbox',
  favorite: false,
  createdAt: at,
  updatedAt: at,
  ...patch,
});

const vault = (patch: Partial<VaultExport> = {}): VaultExport => ({
  schemaVersion: 1,
  exportedAt: at,
  books: [],
  themes: [],
  cards: [],
  boards: [],
  tombstones: [],
  ...patch,
});

describe('page addresses', () => {
  it('reads back every address it writes', () => {
    const routes: Route[] = [
      { tab: 'home', place: {} },
      { tab: 'desk', place: {} },
      { tab: 'themes', place: { theme: null } },
      { tab: 'themes', place: { theme: 'theme_a b/c' } },
      { tab: 'library', place: { book: 'b1' } },
      { tab: 'library', place: { author: 'Writer, A. & Co/Ltd' } },
      { tab: 'graph', place: { theme: 't1' } },
      { tab: 'tabletop', place: { board: 'x' } },
      { tab: 'shuffle', place: {} },
      { tab: 'trash', place: {} },
    ];
    for (const r of routes) expect(parseRoute(formatRoute(r))).toEqual(r);
  });

  it('opens Home for an address it does not know, and survives a mangled one', () => {
    expect(parseRoute('#nonsense').tab).toBe('home');
    expect(parseRoute('#/covers/%E0%A4%A')).toEqual({ tab: 'themes', place: { theme: null } });
  });
});

describe('filing at the Desk', () => {
  const stored = card('c1', { themes: ['t1'], reflection: 'Mine' });
  const known = new Set(['t1', 't2', 't3']);

  it('writes nothing for a card left as it was, or changed and changed back', () => {
    expect(filingPatch(stored, {}, known)).toEqual({});
    const there = editDraft({}, stored, { kind: 'idea', reflection: 'Mine, but longer' });
    const back = editDraft(there, stored, { kind: 'quote', reflection: null });
    expect(back).toEqual({});
  });

  it('puts the reader’s words in the reflection and leaves the passage alone', () => {
    const draft = editDraft({}, stored, { reflection: 'Said my way ', themes: ['t1', 't2', 'gone'] });
    expect(filingPatch(stored, draft, known)).toEqual({ reflection: 'Said my way', themes: ['t1', 't2'] });
  });

  it('changes the passage only when it was edited, never to nothing, and never over a repair', () => {
    const trimmed = editDraft({}, stored, { text: 'Trimmed' });
    expect(filingPatch(stored, trimmed, known)).toEqual({ text: 'Trimmed' });
    expect(filingPatch(stored, editDraft({}, stored, { text: '  ' }), known)).toEqual({});
    expect(filingPatch({ ...stored, text: 'Repaired' }, trimmed, known)).toEqual({});
  });

  it('keeps a note and favorite added in Books after the card was touched at the Desk', () => {
    const blank = card('c2');
    const draft = editDraft({}, blank, { kind: 'craft' });
    const now = { ...blank, reflection: 'A long note', favorite: true };
    expect(deskForm(now, draft)).toMatchObject({ reflection: 'A long note', favorite: true, kind: 'craft' });
    expect(filingPatch(now, draft, known)).toEqual({ kind: 'craft' });
  });

  it('keeps a note that arrives by sync while the card is open', () => {
    const blank = card('c2');
    const draft = editDraft({}, blank, { themes: ['t1'] });
    const synced = { ...blank, reflection: 'Written on the phone', themes: ['t3'] };
    expect(filingPatch(synced, draft, known)).toEqual({ themes: ['t3', 't1'] });
  });

  it('keeps both notes when it changed at the Desk and in the vault', () => {
    const draft = editDraft({}, stored, { reflection: 'From the Desk' });
    const synced = { ...stored, reflection: 'From the phone' };
    expect(filingPatch(synced, draft, known)).toEqual({ reflection: 'From the phone\n\nFrom the Desk' });
    // Typing on from the joined text does not join it a second time
    const more = editDraft(draft, synced, { reflection: `${deskForm(synced, draft).reflection}, and more` });
    expect(filingPatch(synced, more, known).reflection).toBe('From the phone\n\nFrom the Desk, and more');
    // Clearing the note at the Desk does not clear one written elsewhere since
    expect(filingPatch(synced, editDraft({}, stored, { reflection: '' }), known)).toEqual({});
  });
});

describe('what Home and the covers show', () => {
  it('does not count starter cards or hidden books as the reader’s own', () => {
    const books = [book('b1'), book('b2', { hidden: true })];
    const cards = [
      card('card_seed_1', { status: 'kept', themes: ['t1'] }),
      card('c2', { bookId: 'b2', status: 'kept', themes: ['t1'] }),
    ];
    const themes = [theme('t1', 'Patience')];
    expect(readProgress(cards, books, themes)).toEqual({ empty: true, waiting: [], filed: [], readyTheme: null });
    const own = [1, 2, 3].map((n) => card(`own${n}`, { status: 'kept', themes: ['t1'] }));
    expect(readProgress([...cards, ...own], books, themes).readyTheme?.id).toBe('t1');
  });

  it('takes a sample book off the shelf once its quotes are gone, and no other book', () => {
    const books = [book('book_walden'), book('b1')];
    const sample = card('card_seed_2', { bookId: 'book_walden' });
    expect(shelfBooks(books, [sample]).length).toBe(2);
    expect(shelfBooks(books, [{ ...sample, status: 'trash' }]).map((b) => b.id)).toEqual(['b1']);
    expect(shelfBooks(books, [card('mine', { bookId: 'book_walden' })]).length).toBe(2);
  });

  it('keeps one quote for the whole day', () => {
    const cards = [card('a'), card('b'), card('c')];
    const morning = quoteOfTheDay(cards, new Date(2026, 4, 4, 1));
    expect(quoteOfTheDay([...cards].reverse(), new Date(2026, 4, 4, 23))).toEqual(morning);
    expect(quoteOfTheDay([])).toBeNull();
  });

  it('suggests quotes that name the theme, never ones already in it', () => {
    const cards = [
      card('in', { themes: ['t1'], text: 'Patience is bitter' }),
      card('named', { text: 'A patient gardener waits for rain' }),
      card('other', { text: 'Trains run on rails' }),
    ];
    expect(suggestForTheme(theme('t1', 'Patience'), cards).map((c) => c.id)).toEqual(['named']);
  });

  it('shows a name stored surname first the way it is said', () => {
    expect(authorName('Writer,Anna')).toBe('Anna Writer');
    expect(authorName('Anna Writer')).toBe('Anna Writer');
    expect(authorName('Anna Writer, Bo Penn')).toBe('Anna Writer, Bo Penn');
  });

  it('never shows the stand-in an import stores when a file names no author', () => {
    const c = card('c1', { author: 'Unknown Author', locator: { type: 'pdf', page: 4 } });
    expect(sourceLine(c)).toBe('Book b1, page 4');
  });
});

describe('graph', () => {
  const board: TabletopBoard = {
    id: 'x',
    title: 'Chapter',
    intro: '',
    items: [
      { id: 'i2', cardId: 'c2', order: 1, bridgeNote: '' },
      { id: 'i1', cardId: 'c1', order: 0, bridgeNote: 'which leads to' },
    ],
    createdAt: at,
    updatedAt: at,
  };

  it('joins two cards that have a written thought between them', () => {
    expect(bridgedPairs([board])).toEqual([{ from: 'c1', to: 'c2', note: 'which leads to' }]);
  });

  it('leaves hidden books out and never links to a missing dot', () => {
    const books = [book('b1'), book('b2', { hidden: true })];
    const cards = [
      card('c1', { status: 'kept', themes: ['t1', 'gone'] }),
      card('c2', { status: 'kept', bookId: 'b2' }),
    ];
    const g = buildGraph(cards, books, [theme('t1', 'Patience')], [board]);
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(g.nodes.some((n) => n.ref === 'c2' || n.ref === 'b2')).toBe(false);
    for (const l of g.links) {
      expect(ids.has(endId(l.source))).toBe(true);
      expect(ids.has(endId(l.target))).toBe(true);
    }
  });
});

describe('a new device', () => {
  it('changes nothing in the vault it joins', () => {
    const remote = vault({
      books: [book('b1')],
      themes: [theme('t1', 'Patience')],
      cards: [card('card_seed_1', { status: 'kept', themes: ['t1'] }), card('c1')],
    });
    const joined = mergeVaults(vault(), remote);
    expect(joined.books).toEqual(remote.books);
    expect(joined.themes).toEqual(remote.themes);
    expect(joined.cards).toEqual(remote.cards);
    expect(joined.tombstones).toEqual([]);
  });
});
