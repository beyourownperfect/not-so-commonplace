import type { Card, TabletopBoard } from '../../db/schema';
import { authorName, isOwnThought } from '../../lib/vault';

/**
 * Pure generator turning a Tabletop synthesis board into a clean, publication-ready Markdown essay
 * with the reader's own words, preserved inline emphasis, bridge prose, and numbered source bibliography.
 */
export function buildBoardEssayMarkdown(board: TabletopBoard, cards: Card[]): string {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const ordered = [...board.items]
    .sort((a, b) => a.order - b.order)
    .map((item) => ({ item, card: cardMap.get(item.cardId) }))
    .filter((entry): entry is { item: TabletopBoard['items'][number]; card: Card } =>
      Boolean(entry.card),
    );

  const lines: string[] = [];
  lines.push(`# ${board.title}`);
  lines.push('');

  if (board.claim?.trim()) {
    lines.push(`*${board.claim.trim()}*`);
    lines.push('');
  }

  if (board.intro.trim()) {
    lines.push(board.intro.trim());
    lines.push('');
  }

  const sources: { label: string; key: string }[] = [];
  const sourceIndex = new Map<string, number>();

  for (const { item, card } of ordered) {
    if (card.reflection.trim()) {
      lines.push(card.reflection.trim());
      lines.push('');
    }

    if (isOwnThought(card)) {
      lines.push(card.text.trim());
    } else {
      const loc = card.locator.page ? `p. ${card.locator.page}` : card.locator.chapter ?? '';
      const key = `${card.bookTitle}|${card.author}|${loc}`;
      let num = sourceIndex.get(key);
      if (!num) {
        num = sources.length + 1;
        sourceIndex.set(key, num);
        sources.push({
          key,
          label: `*${card.bookTitle}*${authorName(card.author) && ` — ${card.author}`}${loc ? ` (${loc})` : ''}`,
        });
      }

      lines.push(`> ${card.text} [${num}]`);
    }
    lines.push('');

    if (item.bridgeNote.trim()) {
      lines.push(item.bridgeNote.trim());
      lines.push('');
    }
  }

  if (sources.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push('## Sources');
    sources.forEach((s, idx) => {
      lines.push(`${idx + 1}. ${s.label}`);
    });
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
