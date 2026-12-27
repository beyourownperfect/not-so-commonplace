import type { BoardItem, TabletopBoard } from '../../db/schema';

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
