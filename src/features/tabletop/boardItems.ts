import type { BoardItem, Card, TabletopBoard } from '../../db/schema';
import { isOwnThought } from '../../lib/vault';

type BoardText = Pick<TabletopBoard, 'intro' | 'items'>;

export const inOrder = (items: BoardItem[]) => [...items].sort((a, b) => a.order - b.order);
export const renumber = (items: BoardItem[]) => items.map((item, order) => ({ ...item, order }));

const joined = (first: string, second: string) =>
  [first.trimEnd(), second.trim()].filter(Boolean).join('\n\n');

/**
 * Takes cards off a board without losing what was written after them: each note moves up to the
 * card before, or to the opening, so it keeps its place in the chapter.
 */
export function withoutItems(board: BoardText, gone: (item: BoardItem) => boolean): BoardText {
  let intro = board.intro;
  const kept: BoardItem[] = [];
  for (const item of inOrder(board.items)) {
    if (!gone(item)) {
      kept.push({ ...item });
    } else if (item.bridgeNote.trim()) {
      const before = kept[kept.length - 1];
      if (before) before.bridgeNote = joined(before.bridgeNote, item.bridgeNote);
      else intro = joined(intro, item.bridgeNote);
    }
  }
  return { intro, items: renumber(kept) };
}

/** For a note whose next card has changed: the card it was written to lead to, or null for a closing. */
export type MovedNotes = Record<string, string | null>;

/** Notes that no longer lead where they were written to lead. One that does again is dropped. */
export function movedNotes(before: BoardItem[], after: BoardItem[], known: MovedNotes = {}): MovedNotes {
  const nextOf = (items: BoardItem[]) =>
    new Map(inOrder(items).map((item, i, all) => [item.id, all[i + 1]?.cardId ?? null]));
  const was = nextOf(before);
  const now = nextOf(after);
  const moved: MovedNotes = {};
  for (const item of after) {
    if (!item.bridgeNote.trim() || !was.has(item.id)) continue;
    const meant = item.id in known ? known[item.id] : was.get(item.id)!;
    if (meant !== now.get(item.id)) moved[item.id] = meant;
  }
  return moved;
}

export interface Entry {
  item: BoardItem;
  card: Card;
}

/** Something the chapter still needs from the reader. `field` is the id of the box to write it in. */
export interface Gap {
  kind: 'claim' | 'words' | 'join';
  field: string;
}

export const fieldId = (kind: Gap['kind'], itemId = '') => `chapter-${kind}${itemId && `-${itemId}`}`;

/** What is still to write, from the top of the chapter down. The closing thought is up to the reader. */
export function chapterGaps(claim: string, entries: Entry[]): Gap[] {
  const gaps: Gap[] = claim.trim() ? [] : [{ kind: 'claim', field: fieldId('claim') }];
  entries.forEach(({ item, card }, i) => {
    if (!isOwnThought(card) && !card.reflection.trim()) {
      gaps.push({ kind: 'words', field: fieldId('words', item.id) });
    }
    if (i < entries.length - 1 && !item.bridgeNote.trim()) {
      gaps.push({ kind: 'join', field: fieldId('join', item.id) });
    }
  });
  return gaps;
}

/** Enough of a card to know which one is meant. */
export function firstWords(card: Card): string {
  const words = card.text.replace(/==|__/g, '').trim().split(/\s+/);
  const start = words.slice(0, 5).join(' ').replace(/[\s.,;:!?…]+$/, '');
  return words.length > 5 ? `${start}…` : start;
}
