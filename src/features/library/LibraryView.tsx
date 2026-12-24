import { AlignLeft, BookOpen, Eye, EyeOff, LayoutGrid, Trash2, Upload, User, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { HighlightLedger } from '../../components/HighlightLedger';
import { IndexCard } from '../../components/IndexCard';
import type { Card } from '../../db/schema';
import { useAppStore } from '../../store/useAppStore';

type SortMode = 'page' | 'newest' | 'favorites';
const PAGE_SIZE = 24;

export function LibraryView() {
  const books = useAppStore((s) => s.books);
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const selectedBookId = useAppStore((s) => s.selectedBookFilter);
  const selectedAuthor = useAppStore((s) => s.selectedAuthorFilter);
  const setBookFilter = useAppStore((s) => s.setBookFilter);
  const setAuthorFilter = useAppStore((s) => s.setAuthorFilter);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const moveToTrash = useAppStore((s) => s.moveToTrash);
  const deleteBook = useAppStore((s) => s.deleteBook);
  const toggleBookHidden = useAppStore((s) => s.toggleBookHidden);

  const [subView, setSubView] = useState<'books' | 'authors'>('books');
  const [sortMode, setSortMode] = useState<SortMode>('page');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showHidden, setShowHidden] = useState(true);

  const hiddenCount = useMemo(() => books.filter((b) => b.hidden).length, [books]);
  const displayedBooks = useMemo(
    () => (showHidden ? books : books.filter((b) => !b.hidden)),
    [books, showHidden],
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedBookId, selectedAuthor, sortMode]);

  const authors = useMemo(() => {
    const map = new Map<string, { name: string; books: Set<string>; kept: number; inbox: number }>();
    for (const b of books) {
      const e = map.get(b.author) ?? { name: b.author, books: new Set(), kept: 0, inbox: 0 };
      e.books.add(b.id);
      map.set(b.author, e);
    }
    for (const c of cards) {
      if (c.status === 'trash') continue;
      const e = map.get(c.author) ?? { name: c.author, books: new Set(), kept: 0, inbox: 0 };
      e.books.add(c.bookId);
      if (c.status === 'kept') e.kept += 1;
      if (c.status === 'inbox') e.inbox += 1;
      map.set(c.author, e);
    }
    return Array.from(map.values()).sort((a, b) => b.kept - a.kept || a.name.localeCompare(b.name));
  }, [books, cards]);

  const activeCards = useMemo(() => {
    let list: Card[] | null = null;
    if (selectedBookId) {
      list = cards.filter((c) => c.bookId === selectedBookId && c.status !== 'trash');
    } else if (selectedAuthor) {
      list = cards.filter((c) => c.author === selectedAuthor && c.status !== 'trash');
    }
    if (!list) return null;

    const sorted = [...list];
    if (sortMode === 'page') {
      sorted.sort((a, b) => {
        const pa = a.locator.page ?? a.locator.chapterIndex ?? Number.MAX_SAFE_INTEGER;
        const pb = b.locator.page ?? b.locator.chapterIndex ?? Number.MAX_SAFE_INTEGER;
        return pa !== pb ? pa - pb : a.createdAt.localeCompare(b.createdAt);
      });
    } else if (sortMode === 'favorites') {
      sorted.sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.createdAt.localeCompare(a.createdAt));
    } else {
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return sorted;
  }, [cards, selectedBookId, selectedAuthor, sortMode]);

  const activeBook = books.find((b) => b.id === selectedBookId) ?? null;
  const shownCards = activeCards ? activeCards.slice(0, visibleCount) : [];
  const remaining = activeCards ? Math.max(0, activeCards.length - shownCards.length) : 0;

  return (
    <section className="space-y-7 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">Library Shelf</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            Every book you’ve read and every voice gathered into your second brain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'books' && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => {
                audioEngine.play('plop');
                setShowHidden((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 font-sans text-[11px] text-ink-muted transition-colors hover:border-accent/40 hover:text-ink"
              title={showHidden ? 'Hide tucked-away books from shelf' : 'Show tucked-away books'}
            >
              {showHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              <span>{hiddenCount} hidden</span>
            </button>
          )}
          <div className="flex rounded-full border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.play('plop');
                setSubView('books');
                setAuthorFilter(null);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 font-sans text-xs transition-colors ${
                subView === 'books' ? 'bg-accent text-paper' : 'text-ink-soft hover:text-ink'
              }`}
            >
              <BookOpen className="h-3 w-3" /> Books ({books.length})
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.play('plop');
                setSubView('authors');
                setBookFilter(null);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 font-sans text-xs transition-colors ${
                subView === 'authors' ? 'bg-accent text-paper' : 'text-ink-soft hover:text-ink'
              }`}
            >
              <User className="h-3 w-3" /> Authors ({authors.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 font-sans text-xs font-medium text-paper hover:opacity-90"
          >
            <Upload className="h-3.5 w-3.5" /> Add Book
          </button>
        </div>
      </div>

      {/* Selected Book or Author drilldown */}
      {activeCards ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <p className="font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                {activeBook
                  ? `${activeBook.format.toUpperCase()} · ${activeBook.author} · ${activeCards.length} highlights`
                  : `Author Collection · ${activeCards.length} highlights`}
              </p>
              <h3 className="font-serif text-2xl font-medium text-ink">
                {activeBook ? activeBook.title : selectedAuthor}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="rounded-full border border-border bg-paper px-3 py-1.5 font-sans text-xs text-ink-soft focus:border-accent focus:outline-none"
              >
                <option value="page">Reading order (Page ↑)</option>
                <option value="favorites">Favorites first</option>
                <option value="newest">Newest first</option>
              </select>

              <div className="flex rounded-full border border-border bg-paper p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('plop');
                    updateSettings({ cardViewMode: 'cards' });
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] ${
                    settings.cardViewMode === 'cards' ? 'bg-accent text-paper' : 'text-ink-soft'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" /> Cards
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('plop');
                    updateSettings({ cardViewMode: 'ledger' });
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] ${
                    settings.cardViewMode === 'ledger' ? 'bg-accent text-paper' : 'text-ink-soft'
                  }`}
                >
                  <AlignLeft className="h-3 w-3" /> List
                </button>
              </div>

              {activeBook && (
                <button
                  type="button"
                  onClick={() => void toggleBookHidden(activeBook.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 font-sans text-xs text-ink-soft hover:border-accent/40 hover:text-ink"
                  title={activeBook.hidden ? 'Bring highlights back everywhere' : 'Hide highlights from Desk, Themes, Shuffle & Graph'}
                >
                  {activeBook.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {activeBook.hidden ? 'Show' : 'Hide'}
                </button>
              )}
              {activeBook?.format === 'epub' && activeBook.hasLocalFile && (
                <button
                  type="button"
                  onClick={() => openBookReader(activeBook.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3.5 py-1.5 font-sans text-xs text-accent hover:bg-accent hover:text-paper"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Read EPUB
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setBookFilter(null);
                  setAuthorFilter(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 font-sans text-xs text-ink-soft hover:text-ink"
              >
                <X className="h-3.5 w-3.5" /> Back
              </button>
            </div>
          </div>

          {settings.cardViewMode === 'ledger' ? (
            <HighlightLedger
              cards={shownCards}
              themes={themes}
              showBookMeta={!activeBook}
              onOpenSource={(c) => openBacktrack(c.id)}
              onDelete={(c) => void moveToTrash(c.id)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {shownCards.map((card) => (
                <IndexCard
                  key={card.id}
                  card={card}
                  themes={themes}
                  compact
                  onOpenSource={(c) => openBacktrack(c.id)}
                  onDelete={(c) => void moveToTrash(c.id)}
                />
              ))}
            </div>
          )}

          {remaining > 0 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('plop');
                  setVisibleCount((v) => v + PAGE_SIZE);
                }}
                className="rounded-full border border-border bg-card px-5 py-2 font-sans text-xs text-ink-soft hover:border-accent/50 hover:text-ink"
              >
                Show {Math.min(PAGE_SIZE, remaining)} more ({remaining} left)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(activeCards.length)}
                className="font-sans text-xs text-ink-muted hover:text-accent"
              >
                Show all
              </button>
            </div>
          )}
        </div>
      ) : subView === 'books' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedBooks.map((book) => {
            const kept = cards.filter((c) => c.bookId === book.id && c.status === 'kept').length;
            const inbox = cards.filter((c) => c.bookId === book.id && c.status === 'inbox').length;
            return (
              <article
                key={book.id}
                className={`group relative flex flex-col justify-between rounded-2xl border border-border p-5 shadow-stack transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:shadow-card-hover stock-${book.coverColor} ${
                  book.hidden ? 'opacity-60 hover:opacity-90' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('flip');
                    // Auto-select calm List view for highlight-heavy books (12+)
                    if (kept + inbox >= 12) updateSettings({ cardViewMode: 'ledger' });
                    setBookFilter(book.id);
                  }}
                  className="text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full border border-border bg-paper/70 px-2 py-0.5 font-sans text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                      {book.format}
                      {book.hasLocalFile ? ' · local' : ''}
                    </span>
                    {book.hidden && (
                      <span className="inline-flex items-center gap-1 font-sans text-[10px] text-ink-muted">
                        <EyeOff className="h-3 w-3" /> hidden
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-serif text-2xl font-medium leading-snug text-ink">
                    {book.title}
                  </h3>
                  <p className="mt-1 font-note text-[18px] text-ink-soft">{book.author}</p>
                </button>

                <div className="mt-6 flex items-center justify-between border-t border-border/50 pt-3 font-sans text-xs text-ink-muted">
                  <span>
                    <strong className="text-ink">{kept}</strong> filed
                    {inbox > 0 ? ` · ${inbox} waiting` : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    {book.format === 'epub' && book.hasLocalFile && (
                      <button
                        type="button"
                        onClick={() => openBookReader(book.id)}
                        className="rounded-full px-2.5 py-1 text-[11px] text-accent hover:bg-accent-soft"
                      >
                        Read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleBookHidden(book.id)}
                      className={`rounded-full p-1.5 transition-opacity hover:bg-accent-soft hover:text-accent ${
                        book.hidden ? 'opacity-100 text-accent' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                      }`}
                      title={book.hidden ? 'Bring highlights back' : 'Quietly hide highlights'}
                      aria-label={book.hidden ? `Show ${book.title} highlights` : `Hide ${book.title} highlights`}
                    >
                      {book.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove "${book.title}" and all its cards?`)) {
                          void deleteBook(book.id);
                        }
                      }}
                      className="rounded-full p-1.5 opacity-0 transition-opacity hover:bg-rose-500/10 hover:text-rose-700 group-hover:opacity-100"
                      title="Delete book"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {authors.map((a) => (
            <button
              key={a.name}
              type="button"
              onClick={() => {
                audioEngine.play('flip');
                setAuthorFilter(a.name);
              }}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/45"
            >
              <div className="min-w-0">
                <h3 className="truncate font-serif text-xl font-medium text-ink">{a.name}</h3>
                <p className="mt-0.5 font-sans text-xs text-ink-muted">
                  {a.books.size} book{a.books.size === 1 ? '' : 's'}
                </p>
              </div>
              <span className="rounded-full border border-border bg-paper px-3 py-1 font-hand text-xl text-accent">
                {a.kept}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
