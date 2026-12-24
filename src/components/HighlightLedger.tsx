import { BookOpen, Star, Trash2 } from 'lucide-react';
import { CARD_KIND_META, STOCK_COLOR_META, type Card, type Theme } from '../db/schema';
import { useAppStore } from '../store/useAppStore';
import { FormattedQuote } from './FormattedQuote';

interface HighlightLedgerProps {
  cards: Card[];
  themes: Theme[];
  showBookMeta?: boolean;
  onOpenSource?: (card: Card) => void;
  onThemeClick?: (themeId: string) => void;
  onDelete?: (card: Card) => void;
}

/**
 * Calm single-column reading ledger designed for effortlessly scrolling 50–300+ highlights
 * without heavy card borders or visual clutter. Feels like reading clean marginalia on cream paper.
 */
export function HighlightLedger({
  cards,
  themes,
  showBookMeta = true,
  onOpenSource,
  onThemeClick,
  onDelete,
}: HighlightLedgerProps) {
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const isDark = useAppStore((s) => s.settings.themeMode === 'dark');

  return (
    <div className="mx-auto max-w-[760px] divide-y divide-border/70 rounded-2xl border border-border/80 bg-card/85 px-5 py-2 shadow-card sm:px-8">
      {cards.map((card) => {
        const accentColor = isDark
          ? STOCK_COLOR_META[card.stockColor].darkSwatch
          : STOCK_COLOR_META[card.stockColor].swatch;
        const cardThemes = card.themes
          .map((id) => themes.find((t) => t.id === id))
          .filter((t): t is Theme => Boolean(t));
        const loc = card.locator.page
          ? `p. ${card.locator.page}`
          : card.locator.chapter
            ? card.locator.chapter
            : '';

        return (
          <article
            key={card.id}
            style={{ borderLeftColor: accentColor }}
            className="group relative border-l-[3px] py-5 pl-5 transition-colors hover:bg-paper/45"
          >
            <blockquote
              className={`font-serif text-[18.5px] leading-[1.72] text-ink ${
                card.kind === 'craft' ? 'italic' : ''
              }`}
            >
              “<FormattedQuote text={card.text} />”
            </blockquote>

            {card.reflection && (
              <p className="mt-2.5 font-note text-[17px] leading-[1.45] text-ink-soft">
                ↳ {card.reflection}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-ink-muted">
                <button
                  type="button"
                  onClick={() => onOpenSource?.(card)}
                  className="inline-flex items-center gap-1 font-serif text-ink-soft transition-colors hover:text-accent"
                  title="Backtrack to source & echoes"
                >
                  <BookOpen className="h-3 w-3 opacity-70" />
                  {showBookMeta ? (
                    <>
                      <em className="text-ink">{card.bookTitle}</em>
                      <span>· {card.author}</span>
                    </>
                  ) : (
                    <span>{loc || 'Open source'}</span>
                  )}
                  {showBookMeta && loc ? (
                    <span className="font-sans text-[11px] text-ink-muted">({loc})</span>
                  ) : null}
                </button>

                <span className="font-sans text-[10px] uppercase tracking-[0.12em] opacity-70">
                  {CARD_KIND_META[card.kind].shortLabel}
                </span>

                {cardThemes.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onThemeClick?.(t.id)}
                    className="rounded-full border border-border/80 bg-paper/70 px-2 py-0 font-note text-[14px] leading-snug text-ink-soft hover:border-accent/50 hover:text-accent"
                  >
                    {t.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void toggleFavorite(card.id)}
                  className={`rounded-full p-1.5 transition-all active:scale-125 ${
                    card.favorite
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-ink-muted opacity-55 hover:opacity-100 hover:text-amber-600'
                  }`}
                  title={card.favorite ? 'Remove favorite' : 'Mark favorite'}
                >
                  <Star className={`h-3.5 w-3.5 ${card.favorite ? 'fill-current' : ''}`} />
                </button>
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(card)}
                    className="rounded-full p-1.5 text-ink-muted opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-700 group-hover:opacity-100 focus:opacity-100 dark:hover:text-rose-400"
                    title="Move to trash"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
