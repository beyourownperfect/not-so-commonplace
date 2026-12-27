import { useMemo, useRef, useState } from 'react';
import { bookArt } from '../../art/covers';
import { Cover } from '../../components/Cover';
import { QuoteEntry, ShowMore } from '../../components/QuoteEntry';
import type { Card } from '../../db/schema';
import { authorName, count, inReadingOrder, shelfBooks } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';

const PAGE = 20;
type Show = 'all' | 'kept' | 'inbox';

export function LibraryView() {
  const books = useAppStore((s) => s.books);
  const cards = useAppStore((s) => s.cards);
  const bookId = useAppStore((s) => s.selectedBookFilter);
  const author = useAppStore((s) => s.selectedAuthorFilter);
  const go = useAppStore((s) => s.go);
  const openImport = useAppStore((s) => s.setImportModalOpen);
  const list = useRef<HTMLDivElement | null>(null);

  const live = useMemo(() => cards.filter((c) => c.status !== 'trash'), [cards]);
  // Fullest book first, hidden books last
  const shelf = useMemo(() => {
    const size = new Map<string, number>();
    for (const c of live) size.set(c.bookId, (size.get(c.bookId) ?? 0) + 1);
    return shelfBooks(books, live).sort(
      (a, b) =>
        Number(Boolean(a.hidden)) - Number(Boolean(b.hidden)) ||
        (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0) ||
        a.title.localeCompare(b.title),
    );
  }, [books, live]);
  const authors = [...new Set(shelf.map((b) => b.author))].filter(authorName).sort((a, b) => a.localeCompare(b));
  const book = author ? undefined : shelf.find((b) => b.id === bookId) ?? shelf[0];
  const shownCards = author
    ? live.filter((c) => c.author === author)
    : live.filter((c) => c.bookId === book?.id);

  const open = (place: { book?: string; author?: string }) => {
    go('library', place);
    window.requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  return (
    <>
      <section className="wrap flex flex-col gap-5 pb-9 pt-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h1 className="title-xl">Your books</h1>
          {authors.length > 1 && (
            <label className="flex items-center gap-3 text-base font-semibold">
              By author
              <select
                value={author ?? ''}
                onChange={(e) => (e.target.value ? open({ author: e.target.value }) : open({}))}
                className="min-h-[44px] max-w-[220px] border-0 border-b-2 border-ink bg-paper font-normal"
              >
                <option value="">Everyone</option>
                {authors.map((a) => (
                  <option key={a} value={a}>
                    {authorName(a)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="-mx-5 grid auto-cols-[148px] grid-flow-col gap-4 overflow-x-auto px-5 py-1.5 sm:mx-0 sm:grid-flow-row sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] sm:gap-7 sm:overflow-visible sm:px-1.5">
          {shelf.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={b.id === book?.id}
              onClick={() => open({ book: b.id })}
              className={`block self-start text-left ${b.id === book?.id ? 'shadow-[0_0_0_5px_#B5321A]' : ''} ${
                b.hidden ? 'opacity-60' : ''
              }`}
            >
              <Cover art={bookArt(b.title)} title={b.title} note={b.hidden ? [authorName(b.author), 'Hidden'].filter(Boolean).join('. ') : authorName(b.author)} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => openImport(true)}
            className="flex aspect-[3/4] self-start border-2 border-ink p-3.5 text-left font-hand text-[21px]"
          >
            Add a book
          </button>
        </div>
      </section>
      <div ref={list} className="scroll-mt-20">
        {(book || author) && (
          <BookQuotes key={author ?? book?.id} bookId={book?.id} author={author} cards={shownCards} />
        )}
      </div>
    </>
  );
}

function BookQuotes({
  bookId,
  author,
  cards,
}: {
  bookId?: string;
  author: string | null;
  cards: Card[];
}) {
  const book = useAppStore((s) => s.books.find((b) => b.id === bookId));
  const themes = useAppStore((s) => s.themes);
  const go = useAppStore((s) => s.go);
  const toggleBookHidden = useAppStore((s) => s.toggleBookHidden);
  const deleteBook = useAppStore((s) => s.deleteBook);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const [show, setShow] = useState<Show>('all');
  const [shown, setShown] = useState(PAGE);

  const filed = cards.filter((c) => c.status === 'kept').length;
  const waiting = cards.length - filed;
  const rows = useMemo(
    () => cards.filter((c) => show === 'all' || c.status === show).sort(inReadingOrder),
    [cards, show],
  );
  const filters: { id: Show; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'kept', label: 'Filed' },
    { id: 'inbox', label: 'Waiting' },
  ];
  const link = 'min-h-[44px] text-base font-semibold underline underline-offset-4 hover:text-accent';

  return (
    <section className="on-color bg-blush">
      <div className="wrap flex flex-col gap-7 pb-14 pt-9">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 className="title-lg [overflow-wrap:anywhere]">{book?.title ?? authorName(author ?? '')}</h2>
            <p className="text-[17px]">
              {book && authorName(book.author) && `${authorName(book.author)}. `}
              {count(filed, 'quote')} filed, {waiting} waiting.
            </p>
          </div>
          <div role="group" aria-label="Show" className="flex gap-2">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={show === f.id}
                onClick={() => {
                  setShow(f.id);
                  setShown(PAGE);
                }}
                className={`min-h-[44px] rounded-full border-2 border-ink px-[18px] text-base font-semibold ${
                  show === f.id ? 'bg-pine text-white' : ''
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {book && (
          <div className="-mt-4 flex flex-wrap gap-x-6">
            {waiting > 0 && !book.hidden && (
              <button type="button" onClick={() => go('desk')} className={link}>
                Sort at the Desk
              </button>
            )}
            {book.format === 'epub' && book.hasLocalFile && (
              <button type="button" onClick={() => openBookReader(book.id)} className={link}>
                Read the book
              </button>
            )}
            <button type="button" onClick={() => void toggleBookHidden(book.id)} className={link}>
              {book.hidden ? 'Bring it back into view' : 'Hide this book'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Remove “${book.title}” and its ${count(cards.length, 'quote')}? This cannot be undone.`,
                  )
                ) {
                  void deleteBook(book.id);
                }
              }}
              className={link}
            >
              Remove this book
            </button>
          </div>
        )}

        {rows.length === 0 ? (
          <p className="text-[18px]">
            {show === 'inbox'
              ? 'Nothing waiting. Every quote here is filed.'
              : show === 'kept'
                ? 'Nothing filed yet. Sort a few at the Desk.'
                : 'No quotes here yet.'}
          </p>
        ) : (
          <ol className="flex flex-col gap-9">
            {rows.slice(0, shown).map((c, i) => {
              const place = c.locator.page ? `Page ${c.locator.page}` : c.locator.chapter ?? '';
              const prev = rows[i - 1];
              const same = prev && prev.locator.page === c.locator.page && prev.bookId === c.bookId;
              return (
                <li key={c.id} className="flex flex-col gap-x-7 gap-y-1.5 sm:flex-row">
                  <span className="w-[92px] shrink-0 pt-1.5 text-base font-bold">
                    <span className={same ? 'sm:sr-only' : ''}>{place}</span>
                  </span>
                  <div className="min-w-0 max-w-[820px] flex-1">
                    <QuoteEntry card={c} themes={themes} showBook={!book} />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <ShowMore shown={shown} total={rows.length} step={PAGE} onMore={() => setShown((n) => n + PAGE)} />
      </div>
    </section>
  );
}
