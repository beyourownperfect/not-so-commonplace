import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { themeArt } from '../../art/covers';
import { Cover } from '../../components/Cover';
import { FormattedQuote } from '../../components/FormattedQuote';
import { QuoteEntry, ShowMore } from '../../components/QuoteEntry';
import { CARD_KIND_META, type CardKind, type Theme } from '../../db/schema';
import { pickCoverColor } from '../../lib/text';
import {
  count,
  inReadingOrder,
  sourceLine,
  suggestForTheme,
  themesByCount,
  visibleCards,
} from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';
import { CoverGrid } from '../home/HomeView';

const PAGE = 20;

export function ThemesView() {
  const themes = useAppStore((s) => s.themes);
  const themeId = useAppStore((s) => s.selectedThemeFilter);
  const theme = themes.find((t) => t.id === themeId);
  return theme ? <ThemePage key={theme.id} theme={theme} /> : <AllCovers />;
}

function AllCovers() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const addTheme = useAppStore((s) => s.addTheme);
  const openPrintModal = useAppStore((s) => s.openPrintModal);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<CardKind | 'all'>('all');
  const [favorites, setFavorites] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const q = query.trim().toLowerCase();
  const searching = Boolean(q) || favorites || kind !== 'all';
  const found = useMemo(() => {
    if (!searching) return [];
    return visibleCards(cards, books)
      .filter((c) => {
        if (favorites && !c.favorite) return false;
        if (kind !== 'all' && (c.kind !== kind || c.status !== 'kept')) return false;
        return `${c.text} ${c.author} ${c.bookTitle} ${c.reflection}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(b.status === 'kept') - Number(a.status === 'kept') || inReadingOrder(a, b));
  }, [cards, books, q, searching, favorites, kind]);

  return (
    <section className="wrap flex flex-col gap-8 pb-14 pt-4">
      <h1 className="title-xl">Your covers</h1>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="w-full max-w-[420px] text-base font-semibold">
          Find a quote
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="A word, an author or a book"
            className="field mt-1.5 font-normal"
          />
        </label>
        <label className="text-base font-semibold">
          What I like about it
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as CardKind | 'all')}
            className="field mt-1.5 font-normal"
          >
            <option value="all">Anything</option>
            {(Object.keys(CARD_KIND_META) as CardKind[]).map((k) => (
              <option key={k} value={k}>
                {CARD_KIND_META[k].shortLabel}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-[46px] items-center gap-2.5 text-base font-semibold">
          <input
            type="checkbox"
            checked={favorites}
            onChange={(e) => setFavorites(e.target.checked)}
            className="h-5 w-5 accent-[#B5321A]"
          />
          Favorites only
        </label>
      </div>

      {searching ? (
        <div className="flex max-w-[820px] flex-col gap-9">
          <div className="flex flex-wrap items-center justify-between gap-x-6">
            <p role="status" className="text-[18px] font-bold">
              {found.length === 0 ? 'No quote matches that.' : `${count(found.length, 'quote')} found`}
            </p>
            {found.length > 0 && (
              <button
                type="button"
                onClick={() => openPrintModal({ cards: found, title: 'Quotes' })}
                className="btn-text"
              >
                Print these cards
              </button>
            )}
          </div>
          {found.slice(0, shown).map((c) => (
            <QuoteEntry key={c.id} card={c} themes={themes} />
          ))}
          <ShowMore shown={shown} total={found.length} step={PAGE} onMore={() => setShown((n) => n + PAGE)} />
        </div>
      ) : (
        <>
          {themes.length > 0 ? (
            <CoverGrid />
          ) : (
            <p className="max-w-[560px] text-[18px] leading-normal">
              Each theme you file quotes under gets a cover here. Name your first one.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              void addTheme(name, pickCoverColor(name));
              setName('');
            }}
            className="flex max-w-[460px] items-end gap-3"
          >
            <label className="flex-1 text-base font-semibold">
              Start a new cover
              <input
                type="text"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder="Patience"
                className="field mt-1.5 font-normal"
              />
            </label>
            <button type="submit" disabled={!name.trim()} className="btn-dark">
              <Plus aria-hidden="true" className="h-4 w-4" /> Add
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function ThemePage({ theme }: { theme: Theme }) {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const boards = useAppStore((s) => s.boards);
  const go = useAppStore((s) => s.go);
  const updateCard = useAppStore((s) => s.updateCard);
  const createBoard = useAppStore((s) => s.createBoard);
  const editBoard = useAppStore((s) => s.editBoard);
  const deleteTheme = useAppStore((s) => s.deleteTheme);
  const openPrintModal = useAppStore((s) => s.openPrintModal);
  const [shown, setShown] = useState(PAGE);

  const visible = useMemo(() => visibleCards(cards, books), [cards, books]);
  const here = useMemo(
    () => visible.filter((c) => c.themes.includes(theme.id)).sort(inReadingOrder),
    [visible, theme.id],
  );
  const filed = here.filter((c) => c.status === 'kept');
  const waiting = here.length - filed.length;
  const suggested = useMemo(() => suggestForTheme(theme, visible), [theme, visible]);
  const touching = themesByCount(themes.filter((t) => t.id !== theme.id), filed)
    .filter((t) => t.count > 0)
    .slice(0, 4);

  const boardTitle = `On ${theme.name}`;
  const board = boards.find((b) => b.title === boardTitle);

  const toTabletop = async () => {
    if (board) return go('tabletop', { board: board.id });
    const made = await createBoard(boardTitle);
    await editBoard(made.id, () => ({
      items: filed.slice(0, 12).map((c, order) => ({
        id: `bi_${made.id}_${order}`,
        cardId: c.id,
        bridgeNote: '',
        order,
      })),
    }));
    go('tabletop', { board: made.id });
  };

  const remove = () => {
    const tail =
      here.length > 0
        ? ` ${count(here.length, 'quote')} will lose this theme. The quotes themselves stay.`
        : '';
    if (window.confirm(`Delete the ${theme.name} cover?${tail}`)) void deleteTheme(theme.id);
  };

  return (
    <>
      <div className="wrap flex flex-col gap-x-16 gap-y-8 pb-14 pt-2 md:flex-row">
        <div className="flex w-full shrink-0 flex-col gap-4 md:w-[36%] md:max-w-[400px]">
          <h1>
            <Cover
              art={themeArt(theme.name)}
              title={theme.name}
              size="lg"
              ratio="aspect-[4/3] sm:aspect-[16/9] md:aspect-[3/4]"
            />
          </h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <button
              type="button"
              disabled={filed.length === 0 && !board}
              onClick={() => void toTabletop()}
              className="btn-red"
            >
              {board ? 'Open its Tabletop' : 'Lay these on the Tabletop'}
            </button>
            <button
              type="button"
              disabled={filed.length === 0}
              onClick={() => openPrintModal({ cards: filed, title: theme.name })}
              className="btn-text"
            >
              Print the cards
            </button>
            <button type="button" onClick={remove} className="btn-text">
              Delete this cover
            </button>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-11">
          <p className="text-[18px] leading-normal">
            {filed.length > 0
              ? `${count(filed.length, 'quote')} from ${count(new Set(filed.map((c) => c.bookId)).size, 'book')}, ready for when you write about ${theme.name}.`
              : `Nothing is filed on ${theme.name} yet. Pick this theme at the Desk and the quote lands here.`}
            {waiting > 0 && ` ${count(waiting, 'more is', 'more are')} waiting at the Desk.`}
          </p>
          {filed.slice(0, shown).map((c) => (
            <QuoteEntry key={c.id} card={c} themes={themes} except={theme.id} />
          ))}
          <ShowMore shown={shown} total={filed.length} step={PAGE} onMore={() => setShown((n) => n + PAGE)} />

          {suggested.length > 0 && (
            <section className="on-color flex flex-col gap-5 bg-mint p-6">
              <h2 className="font-hand text-[24px]">These may belong here too</h2>
              {suggested.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3">
                  <div className="min-w-0 flex-[1_1_300px]">
                    <p className="mb-1.5 line-clamp-6 font-hand text-[19px] leading-[1.4]">
                      <FormattedQuote text={c.text} />
                    </p>
                    <p className="text-base">
                      {sourceLine(c)}
                      {c.status === 'inbox' && '. Waiting at the Desk'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void updateCard(c.id, { themes: [...c.themes, theme.id] })}
                    className="btn-dark"
                  >
                    Add to {theme.name}
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>

      {touching.length > 0 && (
        <section className="on-color bg-sun">
          <div className="wrap flex flex-col gap-5 pb-12 pt-9">
            <div className="flex flex-wrap items-baseline justify-between gap-x-7">
              <h2 className="title-lg">{theme.name} also touches</h2>
              <button type="button" onClick={() => go('graph', { theme: theme.id })} className="btn-text">
                See it in the graph
              </button>
            </div>
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
              {touching.map(({ theme: t, count: n }) => {
                const shared = filed.find((c) => c.themes.includes(t.id));
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => go('themes', { theme: t.id })}
                    className="flex items-start gap-4 text-left"
                  >
                    <span className="w-[92px] shrink-0">
                      <Cover art={themeArt(t.name)} title={t.name} size="sm" />
                    </span>
                    <span className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-base font-bold">Shares {count(n, 'quote')}</span>
                      {shared && (
                        <span className="line-clamp-4 text-base leading-snug">
                          <FormattedQuote text={shared.text} />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
