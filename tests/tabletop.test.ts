import { describe, expect, it } from 'vitest';
import { TabletopBoardSchema, type BoardItem, type Card, type TabletopBoard } from '../src/db/schema';
import { chapterGaps, firstWords, movedNotes, withoutItems } from '../src/features/tabletop/boardItems';
import { buildBoardEssayMarkdown } from '../src/features/tabletop/exportEssay';
import { laidOver } from '../src/lib/text';
import { OWN_BOOK } from '../src/lib/vault';

const items = (...rows: [string, string][]): BoardItem[] =>
  rows.map(([id, bridgeNote], order) => ({ id, cardId: `card-${id}`, bridgeNote, order }));
const ids = (list: BoardItem[]) => list.map((i) => i.id);

describe('taking cards off a board', () => {
  const board = { intro: 'Opening.', items: items(['a', 'after a'], ['b', 'after b'], ['c', 'after c']) };

  it('moves the note up to the card before', () => {
    const next = withoutItems(board, (i) => i.id === 'b');
    expect(ids(next.items)).toEqual(['a', 'c']);
    expect(next.items[0].bridgeNote).toBe('after a\n\nafter b');
    expect(next.items.map((i) => i.order)).toEqual([0, 1]);
    expect(next.intro).toBe('Opening.');
  });

  it('moves the first card’s note to the opening', () => {
    expect(withoutItems(board, (i) => i.id === 'a').intro).toBe('Opening.\n\nafter a');
  });

  it('keeps every note when every card goes', () => {
    expect(withoutItems(board, () => true)).toEqual({
      intro: 'Opening.\n\nafter a\n\nafter b\n\nafter c',
      items: [],
    });
  });

  it('follows the stored order, adds nothing for an empty note, and leaves its input alone', () => {
    const shuffled = { intro: '', items: [...items(['a', 'after a'], ['b', ' '], ['c', ''])].reverse() };
    const copy = structuredClone(shuffled);
    const next = withoutItems(shuffled, (i) => i.id === 'b');
    expect(ids(next.items)).toEqual(['a', 'c']);
    expect(next.items[0].bridgeNote).toBe('after a');
    expect(shuffled).toEqual(copy);
  });
});

describe('notes whose next card changed', () => {
  const [a, b, c] = items(['a', 'a to b'], ['b', 'b to c'], ['c', '']);
  const at = (...list: BoardItem[]) => list.map((item, order) => ({ ...item, order }));

  it('names the card each note was written for', () => {
    expect(movedNotes([a, b, c], at(b, a, c))).toEqual({ a: 'card-b', b: 'card-c' });
  });

  it('forgets a note once its cards meet again', () => {
    const first = movedNotes([a, b, c], at(b, a, c));
    expect(movedNotes(at(b, a, c), at(a, b, c), first)).toEqual({});
  });

  it('remembers the first pair through several moves', () => {
    const first = movedNotes([a, b, c], at(a, c, b));
    expect(movedNotes(at(a, c, b), at(c, a, b), first)).toEqual({ b: 'card-c' });
  });

  it('marks a closing thought when a card is added after it', () => {
    expect(movedNotes([a, b], at(a, b, c))).toEqual({ b: null });
  });
});

const card = (id: string, patch: Partial<Card> = {}): Card => ({
  id: `card-${id}`,
  bookId: 'b',
  bookTitle: 'Made Up',
  author: 'Nobody',
  text: `Line ${id}.`,
  kind: 'quote',
  themes: [],
  reflection: '',
  favorite: false,
  status: 'kept',
  stockColor: 'sage',
  locator: { type: 'manual' },
  fingerprint: id,
  createdAt: '',
  updatedAt: '',
  ...patch,
});
const board = (patch: Partial<TabletopBoard>): TabletopBoard => ({
  id: 'bd',
  title: 'T',
  intro: '',
  items: [],
  createdAt: '',
  updatedAt: '',
  ...patch,
});

describe('what a chapter still needs', () => {
  const [a, b, c] = items(['a', ''], ['b', 'b to c'], ['c', '']);
  const entries = [
    { item: a, card: card('a') },
    { item: b, card: card('b', { ...OWN_BOOK }) },
    { item: c, card: card('c', { reflection: 'Mine.' }) },
  ];

  it('goes from the top down, and never asks for a closing or for words on your own thought', () => {
    expect(chapterGaps(' ', entries).map((g) => g.field)).toEqual([
      'chapter-claim',
      'chapter-words-a',
      'chapter-join-a',
    ]);
  });

  it('finds none in a finished chapter', () => {
    expect(chapterGaps('Claim.', entries.slice(1))).toEqual([]);
  });
});

describe('naming a card by its first words', () => {
  it('drops marks and end punctuation', () => {
    expect(firstWords(card('a', { text: '==One== two.' }))).toBe('One two');
    expect(firstWords(card('a', { text: 'One two three four five, six' }))).toBe('One two three four five…');
  });
});

describe('saving over a text that changed while typing', () => {
  it('saves what was typed when nothing changed', () => {
    expect(laidOver('old', 'old', 'new')).toBe('new');
    expect(laidOver('old', 'old', '')).toBe('');
  });

  it('keeps a change that arrived meanwhile, without repeating itself on the next save', () => {
    const first = laidOver('from the phone', '', 'ab');
    expect(first).toBe('from the phone\n\nab');
    expect(laidOver(first, 'ab', 'abc')).toBe('from the phone\n\nabc');
  });

  it('takes typed text literally', () => {
    expect(laidOver('x cost', 'cost', '$& $1')).toBe('x $& $1');
  });
});

describe('a board with a claim and cards set aside', () => {
  it('loads with them, and without them as older versions write it', () => {
    const full = board({ claim: 'C.', aside: ['card-a'] });
    expect(TabletopBoardSchema.parse(full)).toEqual(full);
    expect(TabletopBoardSchema.parse(board({}))).toEqual(board({}));
  });

  it('exports the claim, and your own thought as plain text with no source', () => {
    const md = buildBoardEssayMarkdown(
      board({ claim: 'The claim.', items: items(['a', ''], ['b', '']) }),
      [card('a', { ...OWN_BOOK, text: 'My thought.' }), card('b')],
    );
    expect(md).toBe('# T\n\n*The claim.*\n\nMy thought.\n\n> Line b. [1]\n\n---\n\n## Sources\n1. *Made Up* — Nobody\n');
  });
});
