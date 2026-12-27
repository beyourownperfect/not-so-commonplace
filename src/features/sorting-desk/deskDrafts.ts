import type { Card } from '../../db/schema';

/** What the Desk shows: the stored card with the reader's unfiled changes laid over it. */
export type DeskForm = Pick<
  Card,
  'kind' | 'stockColor' | 'themes' | 'reflection' | 'favorite' | 'text'
>;

/** Only the fields the reader touched, each with the stored value it was changed from. */
export type DeskDraft = { [K in keyof DeskForm]?: { from: DeskForm[K]; to: DeskForm[K] } };

const KEY = 'commonplace_desk_drafts_v1';

/** Unfinished sorting stays on this device, outside the vault, until the card is filed. */
function readAll(): Record<string, DeskDraft> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, DeskDraft>;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, DeskDraft>): void {
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // No room or no access: the draft lasts as long as the page
  }
}

export const readDeskDraft = (cardId: string): DeskDraft => readAll()[cardId] ?? {};

export function saveDeskDraft(cardId: string, draft: DeskDraft): void {
  if (Object.keys(draft).length === 0) clearDeskDraft(cardId);
  else writeAll({ ...readAll(), [cardId]: draft });
}

export function clearDeskDraft(cardId: string): void {
  const { [cardId]: _done, ...rest } = readAll();
  writeAll(rest);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Records changes made to what the Desk shows. `null` takes a field back to the stored value. */
export function editDraft(
  draft: DeskDraft,
  card: Card,
  change: { [K in keyof DeskForm]?: DeskForm[K] | null },
): DeskDraft {
  const next: Record<string, unknown> = { ...draft };
  for (const [key, to] of Object.entries(change)) {
    const from = card[key as keyof DeskForm];
    if (to === null || same(from, to)) delete next[key];
    else next[key] = { from, to };
  }
  return next as DeskDraft;
}

/** Two versions of the reader's own words. Neither is dropped unless the other contains it. */
function bothNotes(stored: string, typed: string): string {
  if (stored.includes(typed.trim())) return stored;
  if (typed.includes(stored.trim())) return typed;
  return `${stored.trimEnd()}\n\n${typed}`;
}

/**
 * Lays a draft over the card as it is stored now. A field the reader did not touch always comes
 * from the card, so a note written in Books or arriving by sync shows here and is never filed over.
 */
export function deskForm(card: Card, draft: DeskDraft): DeskForm {
  const { kind, stockColor, themes, reflection, favorite, text } = draft;
  return {
    kind: kind ? kind.to : card.kind,
    stockColor: stockColor ? stockColor.to : card.stockColor,
    favorite: favorite ? favorite.to : card.favorite,
    themes: themes
      ? [
          ...card.themes.filter((id) => themes.to.includes(id) || !themes.from.includes(id)),
          ...themes.to.filter((id) => !themes.from.includes(id) && !card.themes.includes(id)),
        ]
      : card.themes,
    reflection: !reflection
      ? card.reflection
      : reflection.from === card.reflection
        ? reflection.to
        : bothNotes(card.reflection, reflection.to),
    // A repair since the passage was trimmed wins over the trimmed copy of the old passage
    text: text && text.from === card.text ? text.to : card.text,
  };
}

/** Only what differs from the card as stored now, so filing never writes back an old copy. */
export function filingPatch(card: Card, draft: DeskDraft, knownThemes: Set<string>): Partial<Card> {
  const form = deskForm(card, draft);
  const patch: Partial<Card> = {};
  const themes = form.themes.filter((id) => knownThemes.has(id) || card.themes.includes(id));
  if (form.kind !== card.kind) patch.kind = form.kind;
  if (form.stockColor !== card.stockColor) patch.stockColor = form.stockColor;
  if (form.favorite !== card.favorite) patch.favorite = form.favorite;
  if (!same(themes, card.themes)) patch.themes = themes;
  if (form.reflection !== card.reflection) patch.reflection = form.reflection.trim();
  if (form.text.trim() && form.text !== card.text) patch.text = form.text.trim();
  return patch;
}
