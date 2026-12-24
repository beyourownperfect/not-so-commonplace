import { motion } from 'framer-motion';
import { BookOpen, RefreshCw, Sparkles, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { findEchoes } from '../../lib/echoes';
import { useAppStore } from '../../store/useAppStore';

export function ShuffleView() {
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const settings = useAppStore((s) => s.settings);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const [themeId, setThemeId] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const pool = useMemo(
    () =>
      cards.filter((c) => {
        if (c.status !== 'kept') return false;
        if (favoritesOnly && !c.favorite) return false;
        if (themeId !== 'all' && !c.themes.includes(themeId)) return false;
        return true;
      }),
    [cards, themeId, favoritesOnly],
  );

  const drawRandom = (playAudio = true) => {
    if (pool.length === 0) {
      setCurrentId(null);
      return;
    }
    const candidates = pool.length > 1 ? pool.filter((c) => c.id !== currentId) : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    setFlipped(false);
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
            className="preserve-3d relative min-h-[300px] cursor-pointer"
          >
            {/* Front face */}
            <div
              className={`backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl border border-border p-8 shadow-card-hover stock-${card.stockColor} ${
                settings.showRuledLines ? 'ruled-surface' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-sans text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                  Tap card to flip
                </span>
                <div className="flex gap-1.5">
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

              <blockquote className="my-6 text-center font-serif text-[25px] leading-[1.6] text-ink">
                “{card.text}”
              </blockquote>

              <div className="flex items-center justify-between text-ink-soft">
                <span className="font-serif text-[16px]">
                  <em className="text-ink">{card.bookTitle}</em> · {card.author}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleFavorite(card.id);
                  }}
                  className={`rounded-full p-2 transition-transform active:scale-125 ${
                    card.favorite ? 'text-amber-600 dark:text-amber-400' : 'text-ink-muted'
                  }`}
                >
                  <Star className={`h-5 w-5 ${card.favorite ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>

            {/* Back face */}
            <div
              className={`backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-2xl border border-border p-8 shadow-card-hover stock-${card.stockColor}`}
            >
              <div>
                <p className="font-hand text-2xl text-accent">Marginalia & Echoes</p>
                {card.reflection ? (
                  <p className="mt-3 font-note text-[20px] leading-relaxed text-ink">
                    {card.reflection}
                  </p>
                ) : (
                  <p className="mt-3 font-serif italic text-ink-muted">
                    No personal reflection added yet.
                  </p>
                )}

                {echoes.length > 0 && (
                  <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                    <p className="inline-flex items-center gap-1 font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      <Sparkles className="h-3 w-3 text-accent" /> Related echoes
                    </p>
                    {echoes.map(({ card: ec }) => (
                      <p key={ec.id} className="font-serif text-[15px] text-ink-soft">
                        “{ec.text.slice(0, 110)}
                        {ec.text.length > 110 ? '…' : ''}” — <em>{ec.author}</em>
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end">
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
    </section>
  );
}
