import { describe, expect, it } from 'vitest';
import type { BoardItem } from '../src/db/schema';
import { movedNotes, withoutItems } from '../src/features/tabletop/boardItems';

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
