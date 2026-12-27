import { useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { FormattedQuote } from '../../components/FormattedQuote';
import { QuoteEntry } from '../../components/QuoteEntry';
import { findEchoes } from '../../lib/echoes';
import { sourceLine, visibleCards } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';

/** Meet one filed quote again, by chance. */
export function ShuffleView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const go = useAppStore((s) => s.go);

  const [themeId, setThemeId] = useState('all');
  const [favorites, setFavorites] = useState(false);
  const [turn, setTurn] = useState(() => Math.random());
  const [lastId, setLastId] = useState<string | null>(null);

  const pool = useMemo(
    () =>
      visibleCards(cards, books)
        .filter(
          (c) =>
            c.status === 'kept' &&
            (!favorites || c.favorite) &&
            (themeId === 'all' || c.themes.includes(themeId)),
        )
        .sort((a, b) => a.id.localeCompare(b.id)),
    [cards, books, favorites, themeId],
  );
  const fresh = pool.length > 1 ? pool.filter((c) => c.id !== lastId) : pool;
  const card = fresh[Math.floor(turn * fresh.length)];
  const echoes = useMemo(
    () => (card ? findEchoes(card, visibleCards(cards, books), 3) : []),
    [card, cards, books],
  );

  const next = () => {
    audioEngine.play('flip');
    setLastId(card?.id ?? null);
    setTurn(Math.random());
  };

  return (
    <section className="wrap flex flex-col gap-7 pb-14 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h1 className="title-xl">A quote again</h1>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <label className="flex items-center gap-3 text-base font-semibold">
            From
            <select
              value={themeId}
              onChange={(e) => setThemeId(e.target.value)}
              className="min-h-[44px] max-w-[200px] border-0 border-b-2 border-ink bg-paper font-normal"
            >
              <option value="all">every theme</option>
              {themes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-base font-semibold">
            <input
              type="checkbox"
              checked={favorites}
              onChange={(e) => setFavorites(e.target.checked)}
              className="h-5 w-5 accent-[#B5321A]"
            />
            Favorites only
          </label>
        </div>
      </div>

      {card ? (
        <>
          <div className={`stock-${card.stockColor} p-6 sm:p-12`}>
            <div className="max-w-[820px]">
              <QuoteEntry key={card.id} card={card} themes={themes} />
            </div>
          </div>
          <div>
            <button type="button" onClick={next} disabled={pool.length < 2} className="btn-red">
              Show me another
            </button>
          </div>
          {echoes.length > 0 && (
            <section className="flex flex-col gap-5 pt-4">
              <h2 className="font-hand text-[24px]">It sounds like these, from other books</h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {echoes.map(({ card: c }) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openBacktrack(c.id)}
                    className={`stock-${c.stockColor} flex flex-col gap-2.5 p-5 text-left`}
                  >
                    <span className="line-clamp-6 font-hand text-[17px] leading-[1.4]">
                      <FormattedQuote text={c.text} />
                    </span>
                    <span className="text-[15px]">{sourceLine(c)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="flex flex-col items-start gap-4 py-8">
          <p className="max-w-[520px] text-[18px] leading-normal">
            No filed quote to show here yet. File a few at the Desk and they start coming back to you.
          </p>
          <button type="button" onClick={() => go('desk')} className="btn-red">
            Go to the Desk
          </button>
        </div>
      )}
    </section>
  );
}
