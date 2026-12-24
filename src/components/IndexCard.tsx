import { BookOpen, Feather, Lightbulb, Pin, Quote, RotateCcw, Sparkles, Star, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { CARD_KIND_META, type Card, type CardKind, type Theme } from '../db/schema';
import { useAppStore } from '../store/useAppStore';
import { FormattedQuote } from './FormattedQuote';

const KIND_ICONS: Record<CardKind, ReactNode> = {
  craft: <Feather className="h-3.5 w-3.5" />,
  quote: <Quote className="h-3.5 w-3.5" />,
  idea: <Lightbulb className="h-3.5 w-3.5" />,
  reflection: <Sparkles className="h-3.5 w-3.5" />,
};

interface IndexCardProps {
  card: Card;
  themes: Theme[];
  compact?: boolean;
  onOpenSource?: (card: Card) => void;
  onThemeClick?: (themeId: string) => void;
  onDelete?: (card: Card) => void;
  onRestore?: (card: Card) => void;
  children?: ReactNode;
}

export function IndexCard({
  card,
  themes,
  compact = false,
  onOpenSource,
  onThemeClick,
  onDelete,
  onRestore,
  children,
}: IndexCardProps) {
  const showRuledLines = useAppStore((s) => s.settings.showRuledLines);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const pinCardToBoard = useAppStore((s) => s.pinCardToBoard);
  const kindMeta = CARD_KIND_META[card.kind];
  const cardThemes = card.themes
    .map((id) => themes.find((t) => t.id === id))
    .filter((t): t is Theme => Boolean(t));

  const locatorLabel = card.locator.page
    ? `p. ${card.locator.page}`
    : card.locator.chapter
      ? card.locator.chapter
      : '';

  return (
    <article
      className={`group relative flex flex-col rounded-xl border border-border shadow-card transition-all duration-300 hover:shadow-card-hover stock-${card.stockColor} ${
        showRuledLines ? 'ruled-surface' : ''
      } ${compact ? 'min-h-[210px]' : 'min-h-[250px]'}`}
    >
      {/* Top 4x6 header band (Ryan Holiday's top-right theme corner!) */}
      <header className="flex min-h-[54px] items-center justify-between gap-3 px-5 pt-2.5 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-medium uppercase tracking-[0.12em] text-ink-muted">
          {KIND_ICONS[card.kind]}
          {kindMeta.shortLabel}
        </span>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {cardThemes.length > 0 ? (
            cardThemes.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onThemeClick?.(t.id);
                }}
                className="rounded-full border border-border bg-paper/65 px-2.5 py-0.5 font-note text-[15px] leading-tight text-ink-soft transition-colors hover:border-accent/50 hover:text-accent"
                title={`Filter by ${t.name}`}
              >
                {t.name}
              </button>
            ))
          ) : (
            <span className="font-hand text-base text-ink-muted/70">uncategorized</span>
          )}
        </div>
      </header>

      {/* Main quote body */}
      <div className={`flex-1 px-6 ${compact ? 'py-4' : 'py-5'}`}>
        <blockquote
          className={`font-serif leading-[1.68] text-ink ${
            compact ? 'text-[18px]' : 'text-[20px]'
          } ${card.kind === 'craft' ? 'italic' : ''}`}
        >
          “<FormattedQuote text={card.text} />”
        </blockquote>

        {card.reflection && (
          <p className="mt-4 border-l-2 border-accent/40 pl-3 font-note text-[17px] leading-[1.45] text-ink-soft">
            {card.reflection}
          </p>
        )}

        {children}
      </div>

      {/* Footer: Source attribution & quiet actions */}
      <footer className="flex items-center justify-between gap-2 border-t border-border/60 px-5 py-3">
        <button
          type="button"
          onClick={() => onOpenSource?.(card)}
          className="group/src flex min-w-0 items-center gap-1.5 text-left transition-colors hover:text-accent"
          title="Backtrack to source & echoes"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-colors group-hover/src:text-accent" />
          <span className="truncate font-serif text-[14px] text-ink-soft group-hover/src:text-accent">
            <em className="font-medium text-ink group-hover/src:text-accent">{card.bookTitle}</em>
            <span className="mx-1.5 text-ink-muted">·</span>
            {card.author}
            {locatorLabel ? <span className="ml-1.5 font-sans text-[11px] text-ink-muted">({locatorLabel})</span> : null}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {onRestore && (
            <button
              type="button"
              onClick={() => onRestore(card)}
              className="rounded-full p-1.5 text-ink-muted transition-colors hover:bg-accent-soft hover:text-accent"
              title="Restore note"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          {card.status === 'kept' && (
            <button
              type="button"
              onClick={() => void pinCardToBoard(card.id)}
              className="rounded-full p-1.5 text-ink-muted opacity-0 transition-all hover:bg-accent-soft hover:text-accent group-hover:opacity-100 focus:opacity-100"
              title="Pin to Tabletop"
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFavorite(card.id)}
            className={`rounded-full p-1.5 transition-all active:scale-125 ${
              card.favorite
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-ink-muted opacity-70 hover:opacity-100 hover:text-amber-600'
            }`}
            title={card.favorite ? 'Remove favorite' : 'Mark as favorite'}
          >
            <Star className={`h-4 w-4 ${card.favorite ? 'fill-current' : ''}`} />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(card)}
              className="rounded-full p-1.5 text-ink-muted opacity-0 transition-all hover:bg-rose-500/10 hover:text-rose-700 group-hover:opacity-100 focus:opacity-100 dark:hover:text-rose-400"
              title={card.status === 'trash' ? 'Delete permanently' : 'Move to trash'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}
