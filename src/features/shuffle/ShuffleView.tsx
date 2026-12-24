import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Maximize2, RefreshCw, Sparkles, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { FormattedQuote } from '../../components/FormattedQuote';
import { findEchoes } from '../../lib/echoes';
import { useAppStore } from '../../store/useAppStore';

function quoteSizeClass(length: number): string {
  if (length > 420) return 'text-[17px] leading-[1.7] text-left';
  if (length > 220) return 'text-[19px] leading-[1.68] text-left';
  if (length > 110) return 'text-[22px] leading-[1.62] text-center';
  return 'text-[25px] leading-[1.58] text-center';
}

export function ShuffleView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const settings = useAppStore((s) => s.settings);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const [themeId, setThemeId] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const hiddenBookIds = useMemo(
    () => new Set(books.filter((b) => b.hidden).map((b) => b.id)),
    [books],
  );

  const pool = useMemo(
    () =>
      cards.filter((c) => {
        if (c.status !== 'kept') return false;
        if (hiddenBookIds.has(c.bookId)) return false;
        if (favoritesOnly && !c.favorite) return false;
        if (themeId !== 'all' && !c.themes.includes(themeId)) return false;
        return true;
      }),
    [cards, hiddenBookIds, themeId, favoritesOnly],
  );

  const drawRandom = (playAudio = true) => {
    if (pool.length === 0) {
      setCurrentId(null);
      return;
    }
    const candidates = pool.length > 1 ? pool.filter((c) => c.id !== currentId) : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    setFlipped(false);
    setExpanded(false);
    setCurrentId(pick.id);
    if (playAudio) audioEngine.play('flip');
  };

  useEffect(() => {
    if (themeId !== 'all' && !themes.some((t) => t.id === themeId)) {
      setThemeId('all');
    }
  }, [themes, themeId]);

  useEffect(() => {
    if (!currentId || !pool.some((c) => c.id === currentId)) {
      drawRandom(false);
    }
  }, [pool.length, themeId, favoritesOnly]);

  const card = pool.find((c) => c.id === currentId) ?? pool[0] ?? null;
  const echoes = useMemo(() => (card ? findEchoes(card, cards, 2) : []), [card, cards]);

  const locatorLabel = card?.locator.page
    ? `p. ${card.locator.page}`
    : card?.locator.chapter ?? '';

  return (
    <section className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="text-center">
        <h2 className="font-hand text-4xl text-ink">Draw a Quiet Card</h2>
        <p className="mt-1 font-serif text-[16px] text-ink-soft">
          Revisit a forgotten line by theme, mood, or serendipity. Tap the card to flip it over.
        </p>
      </div>

      {/* Mood/theme selector */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            audioEngine.play('plop');
            setThemeId('all');
          }}
          className={`rounded-full border px-3 py-1 font-note text-[16px] transition-colors ${
            themeId === 'all' ? 'border-accent bg-accent text-paper' : 'border-border bg-card text-ink-soft'
          }`}
        >
          Everything
        </button>
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              audioEngine.play('plop');
              setThemeId(t.id);
            }}
            className={`rounded-full border px-3 py-1 font-note text-[16px] transition-colors ${
              themeId === t.id ? 'border-accent bg-accent text-paper' : 'border-border bg-card text-ink-soft'
            }`}
          >
            {t.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            audioEngine.play('plop');
            setFavoritesOnly((v) => !v);
          }}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-sans text-xs transition-colors ${
            favoritesOnly
              ? 'border-amber-500/50 bg-amber-400/20 text-amber-800 dark:text-amber-300'
              : 'border-border bg-card text-ink-soft'
          }`}
        >
          <Star className={`h-3 w-3 ${favoritesOnly ? 'fill-current' : ''}`} /> Favorites
        </button>
      </div>

      {!card ? (
        <p className="py-16 text-center font-hand text-2xl text-ink-muted">
          No kept cards in this stack yet.
        </p>
      ) : (
        <div className="perspective-1000">
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0, rotateY: flipped ? 180 : 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => {
              audioEngine.play('flip');
              setFlipped((f) => !f);
            }}
            className="preserve-3d relative h-[400px] cursor-pointer sm:h-[430px]"
          >
            {/* Front face — internal scroll guarantees long passages NEVER escape the card! */}
            <div
              className={`backface-hidden absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-border p-6 shadow-card-hover sm:p-8 stock-${card.stockColor} ${
                settings.showRuledLines ? 'ruled-surface' : ''
              }`}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-sans text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                    Tap card to flip
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audioEngine.play('plop');
                      setExpanded(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-paper/70 px-2 py-0.5 font-sans text-[10px] text-ink-soft transition-colors hover:border-accent/50 hover:text-accent"
                    title="Open full reading view"
                  >
                    <Maximize2 className="h-2.5 w-2.5" /> Read full
                  </button>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {card.themes.map((id) => {
                    const t = themes.find((th) => th.id === id);
                    return t ? (
                      <span
                        key={id}
                        className="rounded-full border border-border bg-paper/70 px-2.5 py-0.5 font-note text-[15px] text-ink-soft"
                      >
                        {t.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-center overflow-y-auto pr-1">
                <blockquote className={`my-auto font-serif text-ink ${quoteSizeClass(card.text.length)}`}>
                  “<FormattedQuote text={card.text} />”
                </blockquote>
              </div>

              <div className="mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-border/50 pt-3 text-ink-soft">
                <span className="truncate font-serif text-[15.5px]">
                  <em className="text-ink">{card.bookTitle}</em> · {card.author}
                  {locatorLabel ? (
                    <span className="ml-1.5 font-sans text-[11px] text-ink-muted">({locatorLabel})</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleFavorite(card.id);
                  }}
                  className={`shrink-0 rounded-full p-2 transition-transform active:scale-125 ${
                    card.favorite ? 'text-amber-600 dark:text-amber-400' : 'text-ink-muted'
                  }`}
                >
                  <Star className={`h-5 w-5 ${card.favorite ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>

            {/* Back face — honest Marginalia + genuine cross-book Echoes only */}
            <div
              className={`backface-hidden rotate-y-180 absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-border p-6 shadow-card-hover sm:p-8 stock-${card.stockColor}`}
            >
              <div className="flex shrink-0 items-center justify-between pb-3">
                <p className="font-hand text-2xl text-accent">
                  {echoes.length > 0 ? 'Marginalia & Echoes' : 'Marginalia'}
                </p>
                <span className="font-sans text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                  Tap to flip back
                </span>
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-5">
                {card.reflection ? (
                  <p className="font-note text-[20px] leading-relaxed text-ink">
                    {card.reflection}
                  </p>
                ) : (
                  <p className="font-serif italic text-ink-muted">
                    No personal reflection added yet. Open the source page to jot one down.
                  </p>
                )}

                <div className="border-t border-border/60 pt-4">
                  <p className="mb-2 inline-flex items-center gap-1 font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    <Sparkles className="h-3 w-3 text-accent" /> Cross-book echoes
                  </p>
                  {echoes.length > 0 ? (
                    <div className="space-y-2.5">
                      {echoes.map(({ card: ec, sharedWords }) => (
                        <div key={ec.id} className="rounded-lg bg-paper/55 p-3">
                          <p className="font-serif text-[15px] leading-relaxed text-ink-soft">
                            “<FormattedQuote text={ec.text.slice(0, 140)} />
                            {ec.text.length > 140 ? '…' : ''}”
                          </p>
                          <p className="mt-1 font-sans text-[11px] text-ink-muted">
                            <em>{ec.bookTitle}</em> · {ec.author}
                            {sharedWords.length > 0 ? ` · shared: ${sharedWords.slice(0, 2).join(', ')}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="font-serif text-[14.5px] italic leading-relaxed text-ink-muted">
                      No strong cross-book match yet — true semantic AI echoes are coming in a future update so only genuinely connected quotes appear here.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex shrink-0 items-center justify-end gap-2 border-t border-border/50 pt-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-paper/70 px-3.5 py-1.5 font-sans text-xs text-ink-soft hover:border-accent/40 hover:text-ink"
                >
                  <Maximize2 className="h-3.5 w-3.5" /> Read Full
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openBacktrack(card.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-4 py-1.5 font-sans text-xs text-accent hover:bg-accent hover:text-paper"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Open Source Page
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() => drawRandom(true)}
          className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-2.5 font-sans text-xs font-medium text-paper shadow-sm transition-all hover:opacity-90 active:scale-95"
        >
          <RefreshCw className="h-4 w-4" /> Draw Another Card
        </button>
      </div>

      {/* Pop-out Full Reading Modal for long passages */}
      <AnimatePresence>
        {expanded && card && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setExpanded(false)}
              className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Full quote from ${card.bookTitle}`}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className={`fixed inset-x-4 top-[8vh] z-50 mx-auto flex max-h-[84vh] max-w-2xl flex-col overflow-hidden rounded-2xl border border-border shadow-2xl stock-${card.stockColor}`}
            >
              <div className="flex items-center justify-between border-b border-border/60 px-6 py-4">
                <div className="min-w-0">
                  <p className="font-serif text-lg font-medium text-ink truncate">
                    {card.bookTitle}
                    <span className="ml-2 font-normal text-ink-soft">· {card.author}</span>
                  </p>
                  {locatorLabel && (
                    <p className="font-sans text-[11px] text-ink-muted">{locatorLabel}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={card.favorite ? 'Remove favorite' : 'Mark as favorite'}
                    title={card.favorite ? 'Remove favorite' : 'Mark as favorite'}
                    onClick={() => void toggleFavorite(card.id)}
                    className={`rounded-full p-2 hover:bg-paper/60 ${
                      card.favorite ? 'text-amber-600 dark:text-amber-400' : 'text-ink-muted'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${card.favorite ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    aria-label="Close full reading view"
                    title="Close"
                    onClick={() => setExpanded(false)}
                    className="rounded-full p-2 text-ink-muted hover:bg-paper/60 hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-7 py-7 space-y-5">
                <blockquote className="font-serif text-[21px] leading-[1.82] text-ink">
                  “<FormattedQuote text={card.text} />”
                </blockquote>

                {card.reflection && (
                  <p className="border-l-2 border-accent/45 pl-4 font-note text-[19px] leading-relaxed text-ink-soft">
                    {card.reflection}
                  </p>
                )}

                {card.themes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {card.themes.map((id) => {
                      const t = themes.find((th) => th.id === id);
                      return t ? (
                        <span
                          key={id}
                          className="rounded-full border border-border bg-paper/70 px-3 py-0.5 font-note text-[15px] text-ink-soft"
                        >
                          {t.name}
                        </span>
                      ) : null;
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border/60 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    openBacktrack(card.id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 font-sans text-xs font-medium text-paper hover:opacity-90"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Open Source Page
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}
