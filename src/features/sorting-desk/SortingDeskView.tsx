import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Clock,
  Eraser,
  Feather,
  Highlighter,
  Lightbulb,
  Plus,
  Quote,
  SkipForward,
  Sparkles,
  Star,
  Trash2,
  Underline,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { audioEngine } from '../../audio/engine';
import {
  FormattedQuote,
  hasInlineMarkers,
  stripInlineMarkers,
} from '../../components/FormattedQuote';
import {
  CARD_KIND_META,
  STOCK_COLOR_META,
  type CardKind,
  type CardStockColor,
} from '../../db/schema';
import { daysSince } from '../../lib/text';
import { useAppStore } from '../../store/useAppStore';

const KIND_ICON: Record<CardKind, ReactNode> = {
  craft: <Feather className="h-3.5 w-3.5" />,
  quote: <Quote className="h-3.5 w-3.5" />,
  idea: <Lightbulb className="h-3.5 w-3.5" />,
  reflection: <Sparkles className="h-3.5 w-3.5" />,
};

export function SortingDeskView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const stats = useAppStore((s) => s.stats);
  const settings = useAppStore((s) => s.settings);
  const keepCard = useAppStore((s) => s.keepCard);
  const moveToTrash = useAppStore((s) => s.moveToTrash);
  const addTheme = useAppStore((s) => s.addTheme);
  const notify = useAppStore((s) => s.notify);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [inboxBookFilter, setInboxBookFilter] = useState<string>('all');
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  const hiddenBookIds = useMemo(
    () => new Set(books.filter((b) => b.hidden).map((b) => b.id)),
    [books],
  );

  // Sort inbox strictly sequentially from Page 1 -> end of each book!
  const allInbox = useMemo(() => {
    const raw = cards.filter((c) => c.status === 'inbox' && !hiddenBookIds.has(c.bookId));
    return [...raw].sort((a, b) => {
      if (a.bookId !== b.bookId) return a.bookTitle.localeCompare(b.bookTitle);
      const pa = a.locator.page ?? Number.MAX_SAFE_INTEGER;
      const pb = b.locator.page ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      const ca = a.locator.chapterIndex ?? Number.MAX_SAFE_INTEGER;
      const cb = b.locator.chapterIndex ?? Number.MAX_SAFE_INTEGER;
      if (ca !== cb) return ca - cb;
      const pra = a.locator.paragraphIndex ?? Number.MAX_SAFE_INTEGER;
      const prb = b.locator.paragraphIndex ?? Number.MAX_SAFE_INTEGER;
      if (pra !== prb) return pra - prb;
      return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    });
  }, [cards, hiddenBookIds]);

  const inboxBooks = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const c of allInbox) {
      const e = map.get(c.bookId) ?? { id: c.bookId, title: c.bookTitle, count: 0 };
      e.count += 1;
      map.set(c.bookId, e);
    }
    return Array.from(map.values());
  }, [allInbox]);

  const inbox = useMemo(() => {
    const filtered =
      inboxBookFilter === 'all'
        ? allInbox
        : allInbox.filter((c) => c.bookId === inboxBookFilter);
    // Keep skipped cards at the end of this session without mutating timestamps/page order
    const skippedSet = new Set(skippedIds);
    const active = filtered.filter((c) => !skippedSet.has(c.id));
    const skipped = skippedIds
      .map((id) => filtered.find((c) => c.id === id))
      .filter((c): c is (typeof filtered)[number] => Boolean(c));
    return [...active, ...skipped];
  }, [allInbox, inboxBookFilter, skippedIds]);
  const current = inbox[0] ?? allInbox[0] ?? null;

  const [kind, setKind] = useState<CardKind>('quote');
  const [stockColor, setStockColor] = useState<CardStockColor>('cream');
  const [selectedThemes, setSelectedThemes] = useState<string[]>([]);
  const [reflection, setReflection] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [newThemeName, setNewThemeName] = useState('');
  const [streakBurst, setStreakBurst] = useState(false);

  useEffect(() => {
    if (!current) return;
    setKind(current.kind);
    setStockColor(current.stockColor);
    setSelectedThemes(current.themes.filter((id) => themes.some((t) => t.id === id)));
    setReflection(current.reflection);
    setFavorite(current.favorite);
  }, [current?.id]);

  // Also follow the stored text, so a repair made while this card is open is not filed over
  useEffect(() => {
    if (current) setTextDraft(current.text);
  }, [current?.id, current?.text]);

  // Drop deleted theme IDs cleanly if user deletes a theme
  useEffect(() => {
    const valid = new Set(themes.map((t) => t.id));
    setSelectedThemes((prev) => prev.filter((id) => valid.has(id)));
  }, [themes]);

  useEffect(() => {
    if (inboxBookFilter !== 'all' && !allInbox.some((c) => c.bookId === inboxBookFilter)) {
      setInboxBookFilter('all');
    }
  }, [allInbox, inboxBookFilter]);

  const handleKeep = useCallback(async () => {
    if (!current) return;
    const isLast = inbox.length === 1;
    const milestone = await keepCard(current.id, {
      kind,
      stockColor,
      themes: selectedThemes,
      reflection: reflection.trim(),
      text: textDraft.trim() || current.text,
      favorite,
    });
    if (isLast) {
      window.setTimeout(() => audioEngine.play('celebrate'), 160);
      notify('Sorting desk clear! Every card is tucked away nicely.', 'joy');
    } else if (milestone) {
      setStreakBurst(true);
      notify('5 cards sorted — oink, oink, chink! Nicely done.', 'joy');
      window.setTimeout(() => setStreakBurst(false), 1200);
    }
  }, [current, inbox.length, keepCard, kind, stockColor, selectedThemes, reflection, textDraft, favorite, notify]);

  const handleSkip = () => {
    if (!current || inbox.length <= 1) return;
    audioEngine.play('flip');
    setSkippedIds((prev) => [...prev.filter((id) => id !== current.id), current.id]);
  };

  const wrapSelection = (marker: '==' | '__') => {
    const el = textAreaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) {
      notify(`Select a few words in the quote first to ${marker === '==' ? 'highlight' : 'underline'} them.`);
      return;
    }
    const selected = textDraft.slice(start, end);
    // Toggle off if already wrapped with the same marker
    const alreadyWrapped =
      selected.startsWith(marker) && selected.endsWith(marker) && selected.length > 4;
    const replacement = alreadyWrapped
      ? selected.slice(2, -2)
      : `${marker}${selected}${marker}`;
    const updated = textDraft.slice(0, start) + replacement + textDraft.slice(end);
    setTextDraft(updated);
    audioEngine.play('plop');
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + replacement.length);
    });
  };

  const handleTrash = useCallback(async () => {
    if (!current) return;
    await moveToTrash(current.id);
  }, [current, moveToTrash]);

  const handleCreateTheme = async () => {
    if (!newThemeName.trim()) return;
    const theme = await addTheme(newThemeName, stockColor);
    setSelectedThemes((prev) => (prev.includes(theme.id) ? prev : [...prev, theme.id]));
    setNewThemeName('');
  };

  // Peaceful keyboard shortcuts when not typing in an input
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '1') setKind('craft');
      else if (e.key === '2') setKind('quote');
      else if (e.key === '3') setKind('idea');
      else if (e.key === '4') setKind('reflection');
      else if (e.key.toLowerCase() === 'f') {
        setFavorite((prev) => {
          audioEngine.play(!prev ? 'favorite' : 'plop');
          return !prev;
        });
      } else if (e.key.toLowerCase() === 'k' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        void handleKeep();
      } else if (e.key.toLowerCase() === 'd') {
        void handleTrash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, handleKeep, handleTrash]);

  if (!current) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto max-w-xl py-16 text-center"
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-border bg-card shadow-card">
          <Sparkles className="h-7 w-7 text-accent" />
        </div>
        <h2 className="font-hand text-4xl text-ink">Your desk is peacefully clear</h2>
        <p className="mx-auto mt-3 max-w-md font-serif text-lg leading-relaxed text-ink-soft">
          Just like Ryan Holiday’s quiet shelf, let books sit a little while — then bring your
          highlights here to sort what truly deserves a 4×6 card.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-2.5 font-sans text-xs font-medium text-paper transition-opacity hover:opacity-90"
          >
            <Upload className="h-4 w-4" /> Upload a Book or Highlights
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('themes')}
            className="rounded-full border border-border bg-card px-5 py-2.5 font-sans text-xs text-ink-soft hover:border-accent/50 hover:text-ink"
          >
            Browse Theme Boxes
          </button>
        </div>
      </motion.section>
    );
  }

  const age = daysSince(current.createdAt);
  const percolated = age >= settings.incubationDays;

  return (
    <section className="mx-auto max-w-3xl space-y-6 py-2">
      {/* Gentle status header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-hand text-4xl text-ink">The Sorting Desk</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            One card at a time. Keep what resonates, let go of the rest.
          </p>
        </div>
        <div className="flex items-center gap-3 font-sans text-xs text-ink-muted">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
              percolated
                ? 'border-emerald-700/30 bg-emerald-700/10 text-emerald-800 dark:text-emerald-300'
                : 'border-border bg-card text-ink-soft'
            }`}
            title="Ryan Holiday recommends waiting 1–2 weeks before filing highlights."
          >
            <Clock className="h-3 w-3" />
            {percolated ? `Percolated ${age}d` : `Fresh (${age}d)`}
          </span>
          <span className="rounded-full border border-border bg-card px-3 py-1 font-medium text-ink">
            {inbox.length} waiting
          </span>
          <span
            className={`rounded-full border border-border bg-card px-3 py-1 transition-transform ${
              streakBurst ? 'scale-110 border-amber-500 text-amber-700' : ''
            }`}
          >
            {stats.totalSorted} filed
          </span>
        </div>
      </div>

      {/* Book filter pills when highlights from multiple books are waiting */}
      {inboxBooks.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInboxBookFilter('all')}
            className={`rounded-full border px-3 py-1 font-sans text-[11px] transition-colors ${
              inboxBookFilter === 'all'
                ? 'border-accent bg-accent text-paper'
                : 'border-border bg-card text-ink-soft hover:border-accent/40'
            }`}
          >
            All books ({allInbox.length})
          </button>
          {inboxBooks.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setInboxBookFilter(b.id)}
              className={`max-w-[220px] truncate rounded-full border px-3 py-1 font-sans text-[11px] transition-colors ${
                inboxBookFilter === b.id
                  ? 'border-accent bg-accent text-paper'
                  : 'border-border bg-card text-ink-soft hover:border-accent/40'
              }`}
            >
              {b.title} ({b.count})
            </button>
          ))}
        </div>
      )}

      {/* Calm thin progress bar */}
      {allInbox.length > 1 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-border/60">
          <div
            className="h-full rounded-full bg-accent/80 transition-all duration-500"
            style={{
              width: `${Math.min(100, Math.round((stats.totalSorted / Math.max(1, stats.totalSorted + allInbox.length)) * 100))}%`,
            }}
          />
        </div>
      )}

      {/* Main tactile 4x6 card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, x: 40, rotate: 0.7 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          exit={{ opacity: 0, x: -50, rotate: -1 }}
          transition={{ type: 'spring', stiffness: 250, damping: 24 }}
          className={`overflow-hidden rounded-2xl border border-border shadow-card-hover stock-${stockColor}`}
        >
          {/* Upper ruled writing surface ONLY (keeps controls below on crisp solid card stock!) */}
          <div className={settings.showRuledLines ? 'ruled-surface' : ''}>
            {/* Card top bar: source, handwritten № index & favorite */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-3 pb-2 min-h-[54px]">
              <span className="font-serif text-[15px] text-ink-soft">
                <span className="mr-2 font-note text-[16px] text-ink-muted">
                  № {String(stats.totalSorted + 1).padStart(3, '0')}
                </span>
                <em className="font-medium text-ink">{current.bookTitle}</em> · {current.author}
                {current.locator.page ? (
                  <span className="ml-1.5 font-sans text-[11px] text-ink-muted">
                    (p. {current.locator.page})
                  </span>
                ) : null}
              </span>

              <button
                type="button"
                onClick={() => {
                  setFavorite((f) => {
                    audioEngine.play(!f ? 'favorite' : 'plop');
                    return !f;
                  });
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-note text-[15px] transition-all active:scale-110 ${
                  favorite
                    ? 'border-amber-500/50 bg-amber-400/20 text-amber-800 dark:text-amber-300'
                    : 'border-border bg-paper/60 text-ink-muted hover:text-ink'
                }`}
                title="Favorite (shortcut F)"
              >
                <Star className={`h-3.5 w-3.5 ${favorite ? 'fill-current' : ''}`} />
                {favorite ? 'Favorite' : 'Star'}
              </button>
            </div>

            <div className="space-y-4 px-6 pt-4 pb-5">
              {/* Editable highlight text + inline emphasis toolbar */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Select words to emphasize
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => wrapSelection('==')}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-300/20 px-2.5 py-0.5 font-sans text-[11px] text-amber-900 transition-colors hover:bg-amber-300/35 dark:text-amber-200"
                    title="Highlight selected words (==words==)"
                  >
                    <Highlighter className="h-3 w-3" /> Highlight
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => wrapSelection('__')}
                    className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 font-sans text-[11px] text-accent transition-colors hover:bg-accent/20"
                    title="Underline selected words (__words__)"
                  >
                    <Underline className="h-3 w-3" /> Underline
                  </button>
                  {hasInlineMarkers(textDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.play('plop');
                        setTextDraft(stripInlineMarkers(textDraft));
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 font-sans text-[11px] text-ink-muted hover:text-ink"
                      title="Clear all highlights and underlines"
                    >
                      <Eraser className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                ref={textAreaRef}
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                rows={Math.max(3, Math.min(10, Math.ceil(textDraft.length / 72)))}
                className="w-full resize-y bg-transparent font-serif text-[20px] leading-[1.68] text-ink focus:outline-none"
              />

              {hasInlineMarkers(textDraft) && (
                <div className="rounded-xl border border-border/70 bg-paper/55 px-4 py-3">
                  <p className="mb-1 font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Card preview
                  </p>
                  <p className="font-serif text-[19px] leading-[1.66] text-ink">
                    “<FormattedQuote text={textDraft} />”
                  </p>
                </div>
              )}
            </div>

            {/* Marginalia reflection */}
            <div className="border-t border-border/50 pt-3">
              <input
                type="text"
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="Add a brief handwritten note or why this caught your eye…"
                className="w-full bg-transparent font-note text-[19px] text-ink-soft placeholder:text-ink-muted/70 focus:outline-none"
              />
            </div>
            </div>
          </div>

          {/* Clean unruled categorization footer on solid card stock */}
          <div className="space-y-4 border-t border-border/70 bg-paper/30 px-6 py-4">
            {/* Step 1: Card Kind */}
            <div className="space-y-2">
              <p className="font-sans text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                What kind of gem is this? (Keys 1–4)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(CARD_KIND_META) as CardKind[]).map((k) => {
                  const meta = CARD_KIND_META[k];
                  const active = kind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        audioEngine.play('plop');
                        setKind(k);
                        setStockColor(meta.defaultStock);
                      }}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                        active
                          ? 'border-accent bg-accent-soft text-accent shadow-sm'
                          : 'border-border bg-paper/55 text-ink-soft hover:border-accent/40'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-sans text-xs font-medium">
                        {KIND_ICON[k]} {meta.shortLabel}
                      </span>
                      <span className="mt-0.5 line-clamp-1 font-serif text-[12px] opacity-80">
                        {meta.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Top-right Corner Themes */}
            <div className="space-y-2">
              <p className="font-sans text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                Themes (Top-right corner of the card)
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {themes.map((t) => {
                  const active = selectedThemes.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        audioEngine.play('plop');
                        setSelectedThemes((prev) =>
                          active ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                        );
                      }}
                      className={`rounded-full border px-3 py-0.5 font-note text-[16px] transition-all active:scale-95 ${
                        active
                          ? 'border-accent bg-accent text-paper'
                          : 'border-border bg-paper/70 text-ink-soft hover:border-accent/50'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}
                <div className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-paper/50 px-2.5 py-0.5">
                  <input
                    type="text"
                    value={newThemeName}
                    onChange={(e) => setNewThemeName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCreateTheme();
                      }
                    }}
                    placeholder="New theme…"
                    className="w-24 bg-transparent font-note text-[15px] text-ink placeholder:text-ink-muted/70 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateTheme()}
                    className="text-accent hover:opacity-80"
                    title="Create theme"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Step 3: Card Stock Color (Robert Greene color coding) & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/50 pt-4">
              <div className="flex items-center gap-2">
                <span className="font-sans text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Stock:
                </span>
                {(Object.keys(STOCK_COLOR_META) as CardStockColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      audioEngine.play('plop');
                      setStockColor(c);
                    }}
                    style={{ backgroundColor: STOCK_COLOR_META[c].swatch }}
                    className={`h-5 w-5 rounded-full border transition-transform ${
                      stockColor === c ? 'scale-125 border-ink ring-2 ring-accent/30' : 'border-border'
                    }`}
                    title={`${STOCK_COLOR_META[c].label} — ${STOCK_COLOR_META[c].domainHint}`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                {inbox.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-paper/70 px-3 py-2 font-sans text-xs text-ink-muted transition-colors hover:border-accent/40 hover:text-ink"
                    title="Tuck to back of stack for later"
                  >
                    <SkipForward className="h-3.5 w-3.5" /> Skip
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleTrash()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-paper/70 px-4 py-2 font-sans text-xs text-ink-soft transition-colors hover:border-rose-500/40 hover:text-rose-700"
                  title="Move to trash (D)"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Let Go
                </button>
                <button
                  type="button"
                  onClick={() => void handleKeep()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent px-6 py-2 font-sans text-xs font-medium text-paper shadow-sm transition-all hover:opacity-90 active:scale-95"
                  title="Keep & file card (K or Enter)"
                >
                  <Check className="h-4 w-4" /> File Card
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <p className="text-center font-sans text-[11px] text-ink-muted">
        Shortcuts: <kbd className="rounded border border-border px-1">1–4</kbd> kind ·{' '}
        <kbd className="rounded border border-border px-1">F</kbd> star ·{' '}
        <kbd className="rounded border border-border px-1">Enter</kbd> file ·{' '}
        <kbd className="rounded border border-border px-1">D</kbd> let go
      </p>
    </section>
  );
}
