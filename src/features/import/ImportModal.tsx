import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, FileText, Feather, HelpCircle, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { db } from '../../db/database';
import {
  CARD_KIND_META,
  STOCK_COLOR_META,
  type Book,
  type Card,
  type CardKind,
  type CardStockColor,
} from '../../db/schema';
import { computeFingerprint, pickCoverColor, uid } from '../../lib/text';
import { useAppStore } from '../../store/useAppStore';
import { parseCompanionHighlightFile } from './clippingsParser';
import { parseEpubFile } from './epubParser';
import { extractPdfHighlights } from './pdfExtractor';
import { findBookIdByPositions, planPdfImport } from './pdfRepair';
import { autoSync } from '../sync/autoSync';

type ImportMode = 'file' | 'quick' | 'guide';

export function ImportModal() {
  const open = useAppStore((s) => s.importModalOpen);
  const setOpen = useAppStore((s) => s.setImportModalOpen);
  const refresh = useAppStore((s) => s.refresh);
  const notify = useAppStore((s) => s.notify);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openBookReader = useAppStore((s) => s.openBookReader);
  const themes = useAppStore((s) => s.themes);
  const createManualCard = useAppStore((s) => s.createManualCard);

  const [mode, setMode] = useState<ImportMode>('file');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fallbackTitle, setFallbackTitle] = useState('');
  const [fallbackAuthor, setFallbackAuthor] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Quick-capture card state
  const [qText, setQText] = useState('');
  const [qBook, setQBook] = useState('');
  const [qAuthor, setQAuthor] = useState('');
  const [qPage, setQPage] = useState('');
  const [qReflection, setQReflection] = useState('');
  const [qKind, setQKind] = useState<CardKind>('quote');
  const [qThemes, setQThemes] = useState<string[]>([]);
  const [qStock, setQStock] = useState<CardStockColor>('cream');

  const upsertBook = async (
    title: string,
    author: string,
    format: Book['format'],
    extra?: { totalPages?: number; localBlob?: Blob; fileName?: string; mimeType?: string },
  ): Promise<Book> => {
    const allBooks = await db.books.toArray();
    let book = allBooks.find(
      (b) => b.title.toLowerCase() === title.toLowerCase() && b.author.toLowerCase() === author.toLowerCase(),
    );
    const now = new Date().toISOString();
    if (!book) {
      book = {
        id: uid('book'),
        title,
        author,
        format,
        totalPages: extra?.totalPages,
        hasLocalFile: Boolean(extra?.localBlob),
        coverColor: pickCoverColor(title),
        addedAt: now,
        updatedAt: now,
      };
    } else {
      book = {
        ...book,
        totalPages: extra?.totalPages ?? book.totalPages,
        hasLocalFile: extra?.localBlob ? true : book.hasLocalFile,
        updatedAt: now,
      };
    }
    await db.books.put(book);

    if (extra?.localBlob && extra.fileName) {
      await db.bookFiles.put({
        bookId: book.id,
        fileName: extra.fileName,
        mimeType: extra.mimeType || 'application/octet-stream',
        blob: extra.localBlob,
        size: extra.localBlob.size,
        storedAt: now,
      });
    }
    return book;
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatusMessage('Quietly reading your file…');

    try {
      const file = files[0];
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.pdf')) {
        setStatusMessage('Scanning PDF pages for highlights & margin notes…');
        const result = await extractPdfHighlights(file);
        // Recognise a PDF imported before by its highlight positions, whatever it is called now
        const knownBookId = findBookIdByPositions(result.highlights, await db.cards.toArray());
        const knownBook = knownBookId ? await db.books.get(knownBookId) : undefined;
        const bookTitle = knownBook?.title ?? (fallbackTitle.trim() || result.title);
        const bookAuthor = knownBook?.author ?? (fallbackAuthor.trim() || result.author);

        const book = await upsertBook(bookTitle, bookAuthor, 'pdf', {
          totalPages: result.totalPages,
          localBlob: file,
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
        });

        if (result.looksScanned) {
          notify('This PDF appears to be scanned images without OCR text.', 'warn');
          setStatusMessage('No selectable text found (scanned PDF). You can still add quotes manually.');
          await refresh();
          return;
        }

        const plan = await planPdfImport(book, result.highlights, await db.cards.toArray());
        const baseMs = Date.now();
        const newCards: Card[] = [];

        for (let idx = 0; idx < plan.fresh.length; idx++) {
          const { highlight: h, fingerprint: fp } = plan.fresh[idx];
          const ts = new Date(baseMs + idx).toISOString();
          newCards.push({
            id: uid('card'),
            bookId: book.id,
            bookTitle: book.title,
            author: book.author,
            text: h.text,
            kind: 'quote',
            themes: [],
            reflection: h.note,
            favorite: false,
            status: 'inbox',
            stockColor: h.stockColor,
            locator: {
              type: 'pdf',
              page: h.page,
              quadPoints: h.quadPoints,
              contextBefore: h.contextBefore,
              contextAfter: h.contextAfter,
            },
            fingerprint: fp,
            createdAt: ts,
            updatedAt: ts,
          });
        }

        const { repaired, repeats } = await db.transaction('rw', db.cards, async () => {
          const now = new Date().toISOString();
          // Skip any card that changed while the PDF was being read
          const updateIfUnchanged = async (id: string, text: string, patch: Partial<Card>) => {
            const current = await db.cards.get(id);
            if (!current || current.text !== text) return 0;
            return db.cards.update(id, { ...patch, updatedAt: now });
          };
          let repairedCount = 0;
          for (const { id, previousText, ...patch } of plan.repairs) {
            repairedCount += await updateIfUnchanged(id, previousText, patch);
          }
          let repeatCount = 0;
          for (const { id, previousText } of plan.repeats) {
            repeatCount += await updateIfUnchanged(id, previousText, {
              status: 'trash',
              deletedAt: now,
            });
          }
          if (newCards.length > 0) await db.cards.bulkPut(newCards);
          return { repaired: repairedCount, repeats: repeatCount };
        });

        if (newCards.length > 0 || repaired > 0 || repeats > 0) {
          audioEngine.play('celebrate');
          const summary = [
            newCards.length > 0 ? `${newCards.length} new` : '',
            repaired > 0 ? `${repaired} repaired` : '',
            repeats > 0 ? `${repeats} repeated moved to Trash` : '',
          ]
            .filter(Boolean)
            .join(', ');
          notify(`Highlights from ${book.title}: ${summary}.`, 'joy');
          await refresh();
          autoSync.schedulePush();
          setOpen(false);
          setActiveTab('desk');
        } else if (result.highlights.length > 0) {
          audioEngine.play('chink');
          notify('All highlights from this PDF are already in your vault.');
          setStatusMessage('No duplicates added — everything is already safely stored.');
        } else {
          notify('No embedded highlights found in this PDF yet.');
          setStatusMessage('Book saved locally. Zero embedded /Highlight annotations were detected.');
        }
        await refresh();
      } else if (lower.endsWith('.epub')) {
        setStatusMessage('Opening EPUB archive…');
        const parsed = await parseEpubFile(file, file.name);
        const bookTitle = fallbackTitle.trim() || parsed.title;
        const bookAuthor = fallbackAuthor.trim() || parsed.author;
        const book = await upsertBook(bookTitle, bookAuthor, 'epub', {
          totalPages: parsed.chapters.length,
          localBlob: file,
          fileName: file.name,
          mimeType: 'application/epub+zip',
        });
        await refresh();
        audioEngine.play('chink');
        notify(
          `Added "${book.title}". Standard EPUBs don't embed highlights — highlight inside our reader or import a clippings file!`,
          'calm',
        );
        setOpen(false);
        openBookReader(book.id);
      } else {
        // Kindle My Clippings.txt, KOReader JSON, Markdown, TXT
        const text = await file.text();
        const parsed = parseCompanionHighlightFile(
          file.name,
          text,
          fallbackTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
          fallbackAuthor.trim() || 'Unknown Author',
        );
        if (parsed.length === 0) {
          notify('No highlights could be parsed from that file.', 'warn');
          setStatusMessage('Try Kindle My Clippings.txt, KOReader JSON, or blank-line-separated quotes.');
          return;
        }

        const existingFingerprints = new Set((await db.cards.toArray()).map((c) => c.fingerprint));
        const bookCache = new Map<string, Book>();
        const newCards: Card[] = [];
        const baseMs = Date.now();

        for (let idx = 0; idx < parsed.length; idx++) {
          const item = parsed[idx];
          const fp = await computeFingerprint(item.bookTitle, item.text);
          if (existingFingerprints.has(fp)) continue;
          existingFingerprints.add(fp);

          const key = `${item.bookTitle.toLowerCase()}|${item.author.toLowerCase()}`;
          let book = bookCache.get(key);
          if (!book) {
            book = await upsertBook(item.bookTitle, item.author, 'clippings');
            bookCache.set(key, book);
          }

          const ts = new Date(baseMs + idx).toISOString();
          newCards.push({
            id: uid('card'),
            bookId: book.id,
            bookTitle: book.title,
            author: book.author,
            text: item.text,
            kind: 'quote',
            themes: [],
            reflection: item.note,
            favorite: false,
            status: 'inbox',
            stockColor: book.coverColor,
            locator: {
              type: 'manual',
              page: item.page,
              chapter: item.chapter,
            },
            fingerprint: fp,
            createdAt: ts,
            updatedAt: ts,
          });
        }

        if (newCards.length > 0) {
          await db.cards.bulkPut(newCards);
          audioEngine.play('celebrate');
          notify(`Imported ${newCards.length} highlight${newCards.length === 1 ? '' : 's'} into your Sorting Desk!`, 'joy');
          await refresh();
          autoSync.schedulePush();
          setOpen(false);
          setActiveTab('desk');
        } else {
          notify('All highlights from this file were already imported.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong reading that file.';
      notify(msg, 'warn');
      setStatusMessage(msg);
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) return;
    await createManualCard({
      text: qText,
      bookTitle: qBook,
      author: qAuthor,
      page: qPage ? parseInt(qPage, 10) : undefined,
      reflection: qReflection,
      kind: qKind,
      themes: qThemes,
      stockColor: qStock,
      status: 'kept',
    });
    audioEngine.play('chink');
    notify('Saved a new index card to your commonplace box!', 'joy');
    setQText('');
    setQReflection('');
    setQPage('');
    setQThemes([]);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !busy && setOpen(false)}
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            className="fixed inset-x-4 top-[7vh] z-50 mx-auto max-h-[86vh] max-w-xl overflow-y-auto rounded-2xl border border-border bg-paper p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-hand text-3xl text-ink">Add to Not So Commonplace</h2>
                <p className="mt-0.5 font-serif text-[15px] text-ink-soft">
                  Import highlights from a book or jot down a fresh index card.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !busy && setOpen(false)}
                className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-b border-border pb-3">
              <button
                type="button"
                onClick={() => setMode('file')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-sans text-xs font-medium transition-colors ${
                  mode === 'file' ? 'bg-accent text-paper' : 'bg-card text-ink-soft hover:text-ink'
                }`}
              >
                <Upload className="h-3.5 w-3.5" /> Upload Book / Highlights
              </button>
              <button
                type="button"
                onClick={() => setMode('quick')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-sans text-xs font-medium transition-colors ${
                  mode === 'quick' ? 'bg-accent text-paper' : 'bg-card text-ink-soft hover:text-ink'
                }`}
              >
                <Feather className="h-3.5 w-3.5" /> Pen a Card
              </button>
              <button
                type="button"
                onClick={() => setMode('guide')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-sans text-xs font-medium transition-colors ${
                  mode === 'guide' ? 'bg-accent text-paper' : 'bg-card text-ink-soft hover:text-ink'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" /> How to Highlight
              </button>
            </div>

            {mode === 'file' ? (
              <div className="mt-5 space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void handleFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
                    dragging
                      ? 'border-accent bg-accent-soft'
                      : 'border-border bg-card/60 hover:border-accent/50 hover:bg-card'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.epub,.txt,.md,.json,.html,.htm"
                    onChange={(e) => void handleFiles(e.target.files)}
                    className="hidden"
                  />
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <BookOpen className="h-6 w-6" />
                  </div>
                  <p className="font-serif text-lg text-ink">
                    {busy ? 'Reading your pages…' : 'Drop a .pdf, .epub, or highlight file here'}
                  </p>
                  <p className="mt-1 font-sans text-xs text-ink-muted">
                    Adobe/Edge PDFs · Kindle HTML &amp; Clippings · ReadEra JSON · EPUB reader · Markdown
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={fallbackTitle}
                    onChange={(e) => setFallbackTitle(e.target.value)}
                    placeholder="Optional book title override"
                    className="rounded-xl border border-border bg-card px-3.5 py-2.5 font-serif text-[15px] text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    value={fallbackAuthor}
                    onChange={(e) => setFallbackAuthor(e.target.value)}
                    placeholder="Optional author override"
                    className="rounded-xl border border-border bg-card px-3.5 py-2.5 font-serif text-[15px] text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-border/80 bg-card/50 p-3.5 font-serif text-[14px] leading-relaxed text-ink-soft">
                  <FileText className="mr-1.5 inline h-3.5 w-3.5 text-accent" />
                  <strong>PDFs</strong> extract all embedded highlights automatically and stay local so you can jump back to the exact page. <strong>Kindle EPUBs</strong>: export notes as HTML (or drop a DRM-free EPUB to highlight inside our reader).{' '}
                  <button
                    type="button"
                    onClick={() => setMode('guide')}
                    className="underline decoration-accent/50 underline-offset-2 text-accent hover:opacity-80"
                  >
                    See step-by-step guide →
                  </button>
                </div>

                {statusMessage && (
                  <p className="rounded-xl bg-accent-soft px-4 py-2.5 font-note text-base text-accent">
                    {statusMessage}
                  </p>
                )}
              </div>
            ) : mode === 'guide' ? (
              <div className="mt-5 space-y-3.5 font-serif text-[15px] leading-relaxed text-ink-soft">
                <p className="font-hand text-2xl text-ink">
                  Best way to highlight so imports work effortlessly
                </p>

                <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    Microsoft Edge · PDFs (Laptop / Desktop)
                  </p>
                  <p>
                    1. Select text → right-click → <strong>Highlight</strong> (yellow, green, pink, or blue automatically map to card-stock colors).<br />
                    2. Right-click the highlight → <strong>Add comment</strong> to save your marginalia note.<br />
                    3. Press <strong>Ctrl + S</strong> to save, then drop that PDF right into the Upload tab.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    Adobe Acrobat · PDFs
                  </p>
                  <p>
                    Use the standard <strong>Highlight Text</strong> tool (not the freehand pencil!), add optional sticky-note comments, press <strong>Ctrl + S</strong>, and upload the PDF. Re-uploading later only imports <em>new</em> highlights—never duplicates.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    Kindle App · EPUBs (Recommended)
                  </p>
                  <p>
                    1. Open your book in the Kindle app → tap the <strong>Notebook</strong> icon.<br />
                    2. Tap <strong>Share / Export</strong> → <strong>Export Notebook</strong> (email yourself the <code>.html</code> file).<br />
                    3. Upload that <code>.html</code> file here — title, author, page, chapter, and notes import automatically.<br />
                    <span className="text-ink-muted text-[13.5px]">Using a Kindle e-reader via USB? Upload <code>documents/My Clippings.txt</code>.</span>
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
                    ReadEra · Phone
                  </p>
                  <p>
                    For PDFs, make sure highlights are saved inside the PDF file before uploading. For EPUB quotes collected in ReadEra, export your ReadEra JSON backup (or share quotes into a <code>.txt</code> file) and drop it into the Upload tab.
                  </p>
                </div>

                <div className="rounded-xl border border-dashed border-amber-600/35 bg-amber-50/50 p-3.5 text-[14px] text-amber-950 dark:bg-amber-950/25 dark:text-amber-100">
                  <strong>Avoid:</strong> Scanned image-only PDFs (without OCR text) and freehand drawn lines — apps can’t extract text from flat pictures.
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('file')}
                    className="rounded-full bg-accent px-5 py-2 font-sans text-xs font-medium text-paper hover:opacity-90"
                  >
                    Ready to Upload →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleQuickSave(e)} className="mt-5 space-y-4">
                <textarea
                  required
                  rows={4}
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Write a quote, a beautiful sentence, or a thought worth keeping forever…"
                  className="w-full rounded-xl border border-border bg-card px-4 py-3 font-serif text-[17px] leading-relaxed text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={qBook}
                    onChange={(e) => setQBook(e.target.value)}
                    placeholder="Book title"
                    className="rounded-xl border border-border bg-card px-3 py-2 font-serif text-[15px] text-ink focus:border-accent focus:outline-none sm:col-span-1"
                  />
                  <input
                    type="text"
                    value={qAuthor}
                    onChange={(e) => setQAuthor(e.target.value)}
                    placeholder="Author"
                    className="rounded-xl border border-border bg-card px-3 py-2 font-serif text-[15px] text-ink focus:border-accent focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    value={qPage}
                    onChange={(e) => setQPage(e.target.value)}
                    placeholder="Page #"
                    className="rounded-xl border border-border bg-card px-3 py-2 font-serif text-[15px] text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={qReflection}
                  onChange={(e) => setQReflection(e.target.value)}
                  placeholder="Marginalia / why this matters to you (optional)"
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 font-note text-[17px] text-ink focus:border-accent focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(CARD_KIND_META) as CardKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setQKind(k);
                        setQStock(CARD_KIND_META[k].defaultStock);
                      }}
                      className={`rounded-full border px-3 py-1 font-sans text-xs transition-colors ${
                        qKind === k
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border bg-card text-ink-soft hover:border-accent/40'
                      }`}
                    >
                      {CARD_KIND_META[k].label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {themes.map((t) => {
                    const active = qThemes.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setQThemes((prev) =>
                            active ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                          )
                        }
                        className={`rounded-full border px-2.5 py-0.5 font-note text-[15px] transition-colors ${
                          active
                            ? 'border-accent bg-accent text-paper'
                            : 'border-border bg-card text-ink-soft hover:border-accent/40'
                        }`}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-1.5">
                    {(Object.keys(STOCK_COLOR_META) as CardStockColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setQStock(c)}
                        style={{ backgroundColor: STOCK_COLOR_META[c].swatch }}
                        className={`h-5 w-5 rounded-full border transition-transform ${
                          qStock === c ? 'scale-125 border-ink ring-2 ring-accent/30' : 'border-border'
                        }`}
                        title={STOCK_COLOR_META[c].label}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="rounded-full bg-accent px-5 py-2 font-sans text-xs font-medium text-paper transition-opacity hover:opacity-90"
                  >
                    File Index Card
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
