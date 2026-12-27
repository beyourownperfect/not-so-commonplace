import { Star } from 'lucide-react';
import type { Card, Theme } from '../db/schema';
import { sourceLine } from '../lib/vault';
import { useAppStore } from '../store/useAppStore';
import { DraftField } from './DraftField';
import { FormattedQuote } from './FormattedQuote';

/** One quote as it reads on a page: the author's words, where they come from, then yours. */
export function QuoteEntry({
  card,
  themes,
  except,
  showBook = true,
}: {
  card: Card;
  themes: Theme[];
  /** The theme whose page this is, left out of the "On" list. */
  except?: string;
  showBook?: boolean;
}) {
  const go = useAppStore((s) => s.go);
  const updateCard = useAppStore((s) => s.updateCard);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const pinCardToBoard = useAppStore((s) => s.pinCardToBoard);
  const moveToTrash = useAppStore((s) => s.moveToTrash);

  const on = themes.filter((t) => t.id !== except && card.themes.includes(t.id));
  const size = card.text.length < 110 ? 'text-[23px] sm:text-[26px]' : 'text-[20px] sm:text-[22px]';
  const small = 'min-h-[44px] text-[15px] font-semibold underline underline-offset-4 hover:text-accent';

  return (
    <article className="flex flex-col gap-2.5">
      <blockquote className={`font-hand leading-[1.4] [overflow-wrap:anywhere] ${size}`}>
        <FormattedQuote text={card.text} />
      </blockquote>
      <p className="text-base leading-snug">
        {sourceLine(card, { book: showBook }) || 'No page saved'}
        {on.length > 0 && (
          <>
            . {except ? 'Also on ' : 'On '}
            {on.map((t, i) => (
              <span key={t.id}>
                {i > 0 && (i === on.length - 1 ? ' and ' : ', ')}
                <button
                  type="button"
                  onClick={() => go('themes', { theme: t.id })}
                  className="font-semibold underline underline-offset-4 hover:text-accent"
                >
                  {t.name}
                </button>
              </span>
            ))}
          </>
        )}
        {card.status === 'inbox' && '. Waiting at the Desk'}
      </p>
      <label className="text-base font-semibold">
        Your words
        <DraftField
          key={card.id}
          value={card.reflection}
          onSave={(reflection) => void updateCard(card.id, { reflection })}
          rows={Math.min(8, Math.max(1, Math.ceil(card.reflection.length / 70)))}
          placeholder="Say it your way"
          className="mt-1 block min-h-[44px] w-full resize-y border-0 border-b-2 border-ink bg-transparent px-0 py-2 text-[18px] font-normal leading-normal placeholder:text-ink-muted"
        />
      </label>
      <div className="flex flex-wrap items-center gap-x-5">
        <button
          type="button"
          aria-pressed={card.favorite}
          onClick={() => void toggleFavorite(card.id)}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold hover:text-accent"
        >
          <Star aria-hidden="true" className={`h-[18px] w-[18px] ${card.favorite ? 'fill-current' : ''}`} />
          {card.favorite ? 'Favorite' : 'Mark as favorite'}
        </button>
        <button type="button" onClick={() => openBacktrack(card.id)} className={small}>
          See it in the book
        </button>
        {card.status === 'kept' && (
          <button type="button" onClick={() => void pinCardToBoard(card.id)} className={small}>
            Put on the Tabletop
          </button>
        )}
        <button type="button" onClick={() => void moveToTrash(card.id)} className={small}>
          Let it go
        </button>
      </div>
    </article>
  );
}

/** A long list of quotes, shown a page at a time. */
export function ShowMore({
  shown,
  total,
  step,
  onMore,
}: {
  shown: number;
  total: number;
  step: number;
  onMore: () => void;
}) {
  if (shown >= total) return null;
  return (
    <button type="button" onClick={onMore} className="btn-line self-start">
      Show {Math.min(step, total - shown)} more of {total}
    </button>
  );
}
