import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, ChevronLeft, ChevronRight, Link2, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../db/database';
import { pdfjsLib } from '../features/import/pdfExtractor';
import { findEchoes } from '../lib/echoes';
import { authorName, visibleCards } from '../lib/vault';
import { useAppStore } from '../store/useAppStore';
import { DraftField } from './DraftField';
import { FormattedQuote } from './FormattedQuote';

export function SourceBacktracker() {
  const cardId = useAppStore((s) => s.backtrackCardId);
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const books = useAppStore((s) => s.books);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const updateCard = useAppStore((s) => s.updateCard);

  const card = useMemo(() => cards.find((c) => c.id === cardId) ?? null, [cards, cardId]);
  const book = useMemo(() => (card ? books.find((b) => b.id === card.bookId) ?? null : null), [books, card]);
  const echoes = useMemo(() => (card ? findEchoes(card, visibleCards(cards, books), 3) : []), [card, cards, books]);

  const [hasPdfBlob, setHasPdfBlob] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const closeDrawer = () => openBacktrack(null);

  // Load local PDF blob if stored in IndexedDB for true visual backtracking!
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setHasPdfBlob(false);
    pdfDocRef.current = null;

    if (!card || !book || book.format !== 'pdf') return;
    setPdfPage(card.locator.page ?? 1);

    void (async () => {
      const localFile = await db.bookFiles.get(book.id);
      if (!localFile || cancelled) return;
      try {
        const buf = await localFile.blob.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        loadedDoc = doc;
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setHasPdfBlob(true);
      } catch {
        setHasPdfBlob(false);
      }
    })();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      if (loadedDoc) void loadedDoc.destroy();
    };
  }, [card?.id, book?.id, book?.format, card?.locator.page]);

  // Render exact PDF page + highlight overlay
  useEffect(() => {
    if (!hasPdfBlob || !pdfDocRef.current || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    void (async () => {
      const doc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!doc || !canvas) return;
      const page = await doc.getPage(Math.max(1, Math.min(pdfPage, doc.numPages)));
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const targetWidth = 480;
      const scale = targetWidth / baseViewport.width;
      const viewport = page.getViewport({ scale });

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({ canvasContext: ctx, viewport });
      try {
        await renderTask.promise;
      } catch {
        return;
      }

      // Draw gentle glowing amber highlight box over exact source quadPoints!
      if (card && card.locator.page === pdfPage && card.locator.quadPoints?.length) {
        const q = card.locator.quadPoints;
        ctx.save();
        ctx.fillStyle = 'rgba(235, 186, 82, 0.34)';
        ctx.strokeStyle = 'rgba(182, 118, 42, 0.45)';
        ctx.lineWidth = 1;
        for (let i = 0; i + 7 < q.length; i += 8) {
          const xs = [q[i], q[i + 2], q[i + 4], q[i + 6]];
          const ys = [q[i + 1], q[i + 3], q[i + 5], q[i + 7]];
          const [vx1, vy1] = viewport.convertToViewportPoint(Math.min(...xs), Math.max(...ys));
          const [vx2, vy2] = viewport.convertToViewportPoint(Math.max(...xs), Math.min(...ys));
          ctx.fillRect(vx1 - 2, vy1 - 1, vx2 - vx1 + 4, vy2 - vy1 + 2);
          ctx.strokeRect(vx1 - 2, vy1 - 1, vx2 - vx1 + 4, vy2 - vy1 + 2);
        }
        ctx.restore();
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore
      }
    };
  }, [hasPdfBlob, pdfPage, card]);

  return (
    <AnimatePresence>
      {card && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
            className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[540px] flex-col border-l border-border bg-paper shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="min-w-0">
                <h2 className="truncate font-hand text-xl">
                  {card.bookTitle}
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void toggleFavorite(card.id)}
                  className={`flex h-11 w-11 items-center justify-center ${
                    card.favorite ? 'text-amber-600 dark:text-amber-400' : 'text-ink-muted'
                  }`}
                  aria-label="Favorite"
                  aria-pressed={card.favorite}
                >
                  <Star className={`h-4 w-4 ${card.favorite ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close"
                  className="flex h-11 w-11 items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {/* Saved surrounding context */}
              <div className={`p-5 stock-${card.stockColor}`}>
                <p className="mb-3 text-base">
                  {authorName(card.author)}
                  {card.locator.page ? `, page ${card.locator.page}` : ''}
                  {card.locator.chapter ? `, ${card.locator.chapter}` : ''}
                </p>
                {card.locator.contextBefore && (
                  <p className="mb-2 font-serif text-[15px] leading-relaxed text-ink-muted">
                    …{card.locator.contextBefore}
                  </p>
                )}
                <blockquote className="font-hand text-[20px] leading-[1.42]">
                  <FormattedQuote text={card.text} />
                </blockquote>
                {card.locator.contextAfter && (
                  <p className="mt-2 font-serif text-[15px] leading-relaxed text-ink-muted">
                    {card.locator.contextAfter}…
                  </p>
                )}
              </div>

              {/* The reader’s own words */}
              <div>
                <p className="mb-1.5 font-hand text-xl">Say it your way</p>
                <DraftField
                  key={card.id}
                  aria-label="Say it your way"
                  value={card.reflection}
                  onSave={(reflection) => void updateCard(card.id, { reflection })}
                  rows={3}
                  placeholder="Write it as if you were explaining it to a friend"
                  className="field w-full"
                />
              </div>

              {/* Exact PDF page visual viewer when local PDF exists */}
              {hasPdfBlob && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-sans text-[14px] font-medium text-ink-muted">
                      <BookOpen className="h-3.5 w-3.5" /> The page in your PDF
                    </span>
                    <div className="flex items-center gap-2 font-sans text-[15px] text-ink-soft">
                      <button
                        type="button"
                        disabled={pdfPage <= 1}
                        onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                        className="rounded-full border border-border p-1 hover:bg-card disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span>
                        {pdfPage} / {numPages}
                      </span>
                      <button
                        type="button"
                        disabled={pdfPage >= numPages}
                        onClick={() => setPdfPage((p) => Math.min(numPages, p + 1))}
                        className="rounded-full border border-border p-1 hover:bg-card disabled:opacity-35"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-center overflow-x-auto rounded-xl border border-border bg-white p-2 shadow-inner">
                    <canvas ref={canvasRef} className="max-w-full rounded" />
                  </div>
                </div>
              )}

              {/* Open in built-in EPUB reader if local EPUB exists */}
              {book && book.format === 'epub' && book.hasLocalFile && (
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer();
                    openBookReader(book.id, card.locator.chapterIndex);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 font-serif text-[16px] text-accent transition-colors hover:bg-accent hover:text-paper"
                >
                  <BookOpen className="h-4 w-4" /> Open full EPUB book at {card.locator.chapter ?? 'source'}
                </button>
              )}

                            <div className="space-y-3 border-t border-border pt-5">
                <div className="flex items-center gap-2">
                                    <h3 className="font-hand text-xl">It sounds like these, from other books</h3>
                </div>
                {echoes.length === 0 ? (
                  <p className="text-base">Nothing from another book is close to this one yet.</p>
                ) : (
                  <div className="space-y-3">
                    {echoes.map(({ card: echo, sharedThemes, sharedWords }) => (
                      <button
                        key={echo.id}
                        type="button"
                        onClick={() => openBacktrack(echo.id)}
                        className={`block w-full p-4 text-left stock-${echo.stockColor}`}
                      >
                        <p className="font-hand text-[17px] leading-[1.4]">
                          <FormattedQuote text={echo.text} />
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[14px] text-ink-muted">
                          <span className="font-serif">
                            {echo.bookTitle}, {authorName(echo.author)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-sans text-[14px] text-accent">
                            <Link2 className="h-3 w-3" />
                            {sharedThemes
                              .map((id) => themes.find((t) => t.id === id)?.name)
                              .filter(Boolean)
                              .concat(sharedWords)
                              .slice(0, 2)
                              .join(', ')}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
