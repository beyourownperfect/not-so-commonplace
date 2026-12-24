import { BookOpen, Trash2, Upload, User, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { IndexCard } from '../../components/IndexCard';
import { useAppStore } from '../../store/useAppStore';

export function LibraryView() {
  const books = useAppStore((s) => s.books);
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const selectedBookId = useAppStore((s) => s.selectedBookFilter);
  const selectedAuthor = useAppStore((s) => s.selectedAuthorFilter);
  const setBookFilter = useAppStore((s) => s.setBookFilter);
  const setAuthorFilter = useAppStore((s) => s.setAuthorFilter);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const moveToTrash = useAppStore((s) => s.moveToTrash);
  const deleteBook = useAppStore((s) => s.deleteBook);

  const [subView, setSubView] = useState<'books' | 'authors'>('books');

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
    if (selectedBookId) {
      return cards.filter((c) => c.bookId === selectedBookId && c.status !== 'trash');
    }
    if (selectedAuthor) {
      return cards.filter((c) => c.author === selectedAuthor && c.status !== 'trash');
    }
    return null;
  }, [cards, selectedBookId, selectedAuthor]);

  const activeBook = books.find((b) => b.id === selectedBookId) ?? null;

  return (
    <section className="space-y-7 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">Library Shelf</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            Every book you’ve read and every voice gathered into your second brain.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
                {activeBook ? `${activeBook.format.toUpperCase()} · ${activeBook.author}` : 'Author Collection'}
              </p>
              <h3 className="font-serif text-2xl font-medium text-ink">
                {activeBook ? activeBook.title : selectedAuthor}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {activeBook?.format === 'epub' && activeBook.hasLocalFile && (
                <button
                  type="button"
                  onClick={() => openBookReader(activeBook.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3.5 py-1.5 font-sans text-xs text-accent hover:bg-accent hover:text-paper"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Open EPUB Reader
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

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {activeCards.map((card) => (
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
        </div>
      ) : subView === 'books' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => {
            const kept = cards.filter((c) => c.bookId === book.id && c.status === 'kept').length;
            const inbox = cards.filter((c) => c.bookId === book.id && c.status === 'inbox').length;
            return (
              <article
                key={book.id}
                className={`group relative flex flex-col justify-between rounded-2xl border border-border p-5 shadow-stack transition-all hover:-translate-y-0.5 hover:border-accent/45 hover:shadow-card-hover stock-${book.coverColor}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('flip');
                    setBookFilter(book.id);
                  }}
                  className="text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full border border-border bg-paper/70 px-2 py-0.5 font-sans text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                      {book.format}
                      {book.hasLocalFile ? ' · local' : ''}
                    </span>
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
