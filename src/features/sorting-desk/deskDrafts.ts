import type { Card, CardKind, CardStockColor } from '../../db/schema';

export interface DeskForm {
  kind: CardKind;
  stockColor: CardStockColor;
  themes: string[];
  reflection: string;
  favorite: boolean;
  /** Set only once the reader trims or corrects the passage. */
  text: string | null;
  /** The stored passage that `text` was edited from. */
  textFrom: string;
}

const KEY = 'commonplace_desk_drafts_v1';

/** Unfinished sorting stays on this device, outside the vault, until the card is filed. */
function readAll(): Record<string, DeskForm> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, DeskForm>;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, DeskForm>): void {
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // No room or no access: the draft lasts as long as the page
  }
}

export function saveDeskDraft(cardId: string, form: DeskForm): void {
  writeAll({ ...readAll(), [cardId]: form });
}

export function clearDeskDraft(cardId: string): void {
  const { [cardId]: _done, ...rest } = readAll();
  writeAll(rest);
}

export function openDeskForm(card: Card): DeskForm {
  const draft = readAll()[card.id];
  const fresh: DeskForm = {
    kind: card.kind,
    stockColor: card.stockColor,
    themes: card.themes,
    reflection: card.reflection,
    favorite: card.favorite,
    text: null,
    textFrom: card.text,
  };
  if (!draft) return fresh;
  // A repair since the draft was made wins over the trimmed copy of the old passage
  const sameText = draft.textFrom === card.text;
  return { ...fresh, ...draft, text: sameText ? draft.text : null, textFrom: card.text };
}

/** Only what the reader changed, so filing never writes back an old copy of the rest. */
export function filingPatch(card: Card, form: DeskForm, knownThemes: Set<string>): Partial<Card> {
  const patch: Partial<Card> = {};
  const themes = form.themes.filter((id) => knownThemes.has(id));
  const text = form.text?.trim();
  if (form.kind !== card.kind) patch.kind = form.kind;
  if (form.stockColor !== card.stockColor) patch.stockColor = form.stockColor;
  if (themes.join() !== card.themes.join()) patch.themes = themes;
  if (form.reflection.trim() !== card.reflection) patch.reflection = form.reflection.trim();
  if (form.favorite !== card.favorite) patch.favorite = form.favorite;
  if (text && text !== card.text) patch.text = text;
  return patch;
}
