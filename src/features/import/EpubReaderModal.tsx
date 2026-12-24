import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Highlighter, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { parseEpubFile, type ParsedEpub } from './epubParser';

export function EpubReaderModal() {
  const bookId = useAppStore((s) => s.readingBookId);
  const initialChapterIndex = useAppStore((s) => s.readingChapterIndex);
  const books = useAppStore((s) => s.books);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const createManualCard = useAppStore((s) => s.createManualCard);
  const notify = useAppStore((s) => s.notify);

  const [epub, setEpub] = useState<ParsedEpub | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [selectedSnippet, setSelectedSnippet] = useState<{
    text: string;
    paragraphIndex: number;
    before: string;
    after: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const book = books.find((b) => b.id === bookId) ?? null;

  useEffect(() => {
    setEpub(null);
    setSelectedSnippet(null);
    setChapterIdx(initialChapterIndex ?? 0);
    if (!bookId) return;

    setLoading(true);
    void (async () => {
      try {
        const local = await db.bookFiles.get(bookId);
        if (!local) {
          notify('Local EPUB file is not stored on this device.', 'warn');
          openBookReader(null);
          return;
        }
        const parsed = await parseEpubFile(local.blob, local.fileName);
        setEpub(parsed);
        if (initialChapterIndex !== null) {
          setChapterIdx(Math.max(0, Math.min(initialChapterIndex, parsed.chapters.length - 1)));
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not open EPUB file.', 'warn');
        openBookReader(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [bookId, notify, openBookReader]);

  const chapter = epub?.chapters[chapterIdx] ?? null;

  const handleSaveHighlight = async () => {
    if (!selectedSnippet || !book || !chapter) return;
    await createManualCard({
      bookId: book.id,
      bookTitle: book.title,
      author: book.author,
      text: selectedSnippet.text,
      kind: 'quote',
      themes: [],
      stockColor: book.coverColor,
      status: 'inbox',
      chapter: chapter.title,
      chapterIndex: chapter.index,
      paragraphIndex: selectedSnippet.paragraphIndex,
      contextBefore: selectedSnippet.before,
      contextAfter: selectedSnippet.after,
    });
    setSelectedSnippet(null);
    notify('Highlighted & sent to your Sorting Desk!', 'joy');
  };

  return (
    <AnimatePresence>
      {bookId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex flex-col bg-paper"
        >
          <header className="flex items-center justify-between border-b border-border px-6 py-3.5">
            <div className="min-w-0">
              <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                Quiet EPUB Reader · Select any passage or click a paragraph to highlight
              </p>
              <h2 className="truncate font-serif text-xl font-medium text-ink">
                {book?.title ?? epub?.title ?? 'Loading…'}
                {chapter ? <span className="ml-2 text-ink-muted">· {chapter.title}</span> : null}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {epub && (
                <div className="flex items-center gap-1.5 font-sans text-xs text-ink-soft">
                  <button
                    type="button"
                    disabled={chapterIdx <= 0}
                    onClick={() => setChapterIdx((i) => Math.max(0, i - 1))}
                    className="rounded-full border border-border p-1.5 hover:bg-card disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span>
                    {chapterIdx + 1} / {epub.chapters.length}
                  </span>
                  <button
                    type="button"
                    disabled={chapterIdx >= epub.chapters.length - 1}
                    onClick={() => setChapterIdx((i) => Math.min(epub.chapters.length - 1, i + 1))}
                    className="rounded-full border border-border p-1.5 hover:bg-card disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => openBookReader(null)}
                className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="flex flex-1 overflow-hidden">
            {/* Minimal chapter drawer */}
            {epub && epub.chapters.length > 1 && (
              <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-border bg-card/40 p-4 md:block">
                <p className="mb-2 font-hand text-xl text-ink-muted">Chapters</p>
                <ul className="space-y-1">
                  {epub.chapters.map((ch) => (
                    <li key={ch.index}>
                      <button
                        type="button"
                        onClick={() => {
                          setChapterIdx(ch.index);
                          setSelectedSnippet(null);
                        }}
                        className={`w-full truncate rounded-lg px-3 py-1.5 text-left font-serif text-[14px] transition-colors ${
                          ch.index === chapterIdx
                            ? 'bg-accent-soft font-medium text-accent'
                            : 'text-ink-soft hover:bg-card hover:text-ink'
                        }`}
                      >
                        {ch.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </aside>
            )}

            <main className="flex-1 overflow-y-auto px-6 py-10">
              {loading ? (
                <p className="text-center font-hand text-2xl text-ink-muted">Opening the book…</p>
              ) : chapter ? (
                <div className="mx-auto max-w-[660px] space-y-5">
                  <h3 className="font-serif text-3xl font-medium text-ink">{chapter.title}</h3>
                  {chapter.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      onMouseUp={() => {
                        const sel = window.getSelection()?.toString().trim();
                        const chosen = sel && sel.length >= 6 ? sel : p;
                        setSelectedSnippet({
                          text: chosen,
                          paragraphIndex: idx,
                          before: chapter.paragraphs[idx - 1]?.slice(-140) ?? '',
                          after: chapter.paragraphs[idx + 1]?.slice(0, 140) ?? '',
                        });
                      }}
                      className={`cursor-pointer rounded-lg px-2 py-1 font-serif text-[19px] leading-[1.82] text-ink transition-colors hover:bg-amber-200/20 dark:hover:bg-amber-400/10 ${
                        selectedSnippet?.paragraphIndex === idx
                          ? 'bg-amber-200/35 dark:bg-amber-500/20'
                          : ''
                      }`}
                    >
                      {p}
                    </p>
                  ))}
                </div>
              ) : null}
            </main>
          </div>

          <AnimatePresence>
            {selectedSnippet && (
              <motion.div
                initial={{ y: 80, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 80, opacity: 0 }}
                className="fixed bottom-6 left-1/2 z-50 flex w-[92%] max-w-xl -translate-x-1/2 items-center justify-between gap-4 rounded-2xl border border-accent/40 bg-card px-5 py-3.5 shadow-2xl"
              >
                <p className="line-clamp-2 font-serif text-[15px] italic text-ink-soft">
                  “{selectedSnippet.text}”
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSnippet(null)}
                    className="rounded-full px-3 py-1.5 font-sans text-xs text-ink-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveHighlight()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 font-sans text-xs font-medium text-paper hover:opacity-90"
                  >
                    <Highlighter className="h-3.5 w-3.5" /> Capture Highlight
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
