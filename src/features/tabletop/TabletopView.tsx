import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Columns3,
  Download,
  GripVertical,
  LayoutList,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { FormattedQuote } from '../../components/FormattedQuote';
import type { BoardItem, Card } from '../../db/schema';
import { slugify } from '../../lib/text';
import { useAppStore } from '../../store/useAppStore';
import { triggerDownload } from '../sync/backup';
import { buildBoardEssayMarkdown } from './exportEssay';

interface SortableBoardCardProps {
  item: BoardItem;
  card: Card;
  layout: 'row' | 'outline';
  index: number;
  onBridgeChange: (itemId: string, note: string) => void;
  onRemove: (itemId: string) => void;
  onOpenSource: (cardId: string) => void;
}

function SortableBoardCard({
  item,
  card,
  layout,
  index,
  onBridgeChange,
  onRemove,
  onOpenSource,
}: SortableBoardCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : 1,
  };

  const loc = card.locator.page ? `p. ${card.locator.page}` : card.locator.chapter ?? '';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-col gap-2.5 ${
        layout === 'row' ? 'w-[300px] shrink-0 sm:w-[320px]' : 'w-full'
      } ${isDragging ? 'opacity-90 scale-[1.02]' : ''}`}
    >
      <article
        className={`flex flex-col rounded-2xl border border-border p-4 shadow-card transition-shadow stock-${card.stockColor} ${
          isDragging ? 'shadow-2xl ring-2 ring-accent/35' : ''
        }`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="cursor-grab rounded-lg p-1 text-ink-muted hover:bg-paper/60 hover:text-ink active:cursor-grabbing"
              aria-label={`Drag card ${index + 1}`}
              title="Drag to reorder"
            >
              <GripVertical className="h-4 w-4" />
            </button>
            <span className="font-note text-[16px] text-ink-muted">
              № {String(index + 1).padStart(2, '0')}
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenSource(card.id)}
              className="rounded-full p-1 text-ink-muted hover:bg-paper/60 hover:text-accent"
              title="Open source"
            >
              <BookOpen className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="rounded-full p-1 text-ink-muted hover:bg-rose-500/10 hover:text-rose-700"
              title="Remove from board"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <blockquote className="max-h-[190px] overflow-y-auto pr-1 font-serif text-[16.5px] leading-[1.64] text-ink">
          “<FormattedQuote text={card.text} />”
        </blockquote>

        <p className="mt-3 truncate border-t border-border/50 pt-2 font-serif text-[13px] text-ink-soft">
          <em>{card.bookTitle}</em> · {card.author}
          {loc ? <span className="ml-1 font-sans text-[10.5px] text-ink-muted">({loc})</span> : null}
        </p>
      </article>

      {/* Short handwritten bridge note connecting this card to the next */}
      <textarea
        rows={2}
        value={item.bridgeNote}
        onChange={(e) => onBridgeChange(item.id, e.target.value)}
        placeholder="Bridge thought to the next card…"
        className="w-full rounded-xl border border-dashed border-border bg-card/65 px-3 py-2 font-note text-[16px] leading-snug text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
      />
    </div>
  );
}

export function TabletopView() {
  const boards = useAppStore((s) => s.boards);
  const books = useAppStore((s) => s.books);
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const activeBoardId = useAppStore((s) => s.activeBoardId);
  const setActiveBoardId = useAppStore((s) => s.setActiveBoardId);
  const createBoard = useAppStore((s) => s.createBoard);
  const updateBoard = useAppStore((s) => s.updateBoard);
  const deleteBoard = useAppStore((s) => s.deleteBoard);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const openPrintModal = useAppStore((s) => s.openPrintModal);
  const notify = useAppStore((s) => s.notify);

  const [layout, setLayout] = useState<'row' | 'outline'>('row');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [newBoardTitle, setNewBoardTitle] = useState('');

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? null,
    [boards, activeBoardId],
  );

  const hiddenBookIds = useMemo(
    () => new Set(books.filter((b) => b.hidden).map((b) => b.id)),
    [books],
  );
  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const keptCards = useMemo(
    () => cards.filter((c) => c.status === 'kept' && !hiddenBookIds.has(c.bookId)),
    [cards, hiddenBookIds],
  );

  const boardEntries = useMemo(() => {
    if (!activeBoard) return [];
    return [...activeBoard.items]
      .sort((a, b) => a.order - b.order)
      .map((item) => ({ item, card: cardMap.get(item.cardId) }))
      .filter((entry): entry is { item: BoardItem; card: Card } => Boolean(entry.card));
  }, [activeBoard, cardMap]);

  const pinnedIds = useMemo(
    () => new Set(boardEntries.map((e) => e.card.id)),
    [boardEntries],
  );

  const pickerCards = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return keptCards.filter((c) => {
      if (!q) return true;
      return `${c.text} ${c.bookTitle} ${c.author} ${c.reflection}`.toLowerCase().includes(q);
    });
  }, [keptCards, pickerQuery]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (!activeBoard) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const sorted = [...activeBoard.items].sort((a, b) => a.order - b.order);
    const oldIndex = sorted.findIndex((i) => i.id === active.id);
    const newIndex = sorted.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const moved = arrayMove(sorted, oldIndex, newIndex).map((item, idx) => ({
      ...item,
      order: idx,
    }));
    audioEngine.play('flip');
    void updateBoard(activeBoard.id, { items: moved });
  };

  const handlePinToggle = (cardId: string) => {
    if (!activeBoard) return;
    if (pinnedIds.has(cardId)) {
      const next = activeBoard.items
        .filter((i) => i.cardId !== cardId)
        .map((it, idx) => ({ ...it, order: idx }));
      void updateBoard(activeBoard.id, { items: next });
      audioEngine.play('plop');
    } else {
      const next = [
        ...activeBoard.items,
        {
          id: `bi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          cardId,
          bridgeNote: '',
          order: activeBoard.items.length,
        },
      ];
      void updateBoard(activeBoard.id, { items: next });
      audioEngine.play('chink');
    }
  };

  const handleBridgeChange = (itemId: string, note: string) => {
    if (!activeBoard) return;
    const next = activeBoard.items.map((it) =>
      it.id === itemId ? { ...it, bridgeNote: note } : it,
    );
    void updateBoard(activeBoard.id, { items: next });
  };

  const handleExportEssay = () => {
    if (!activeBoard) return;
    const md = buildBoardEssayMarkdown(activeBoard, cards);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    triggerDownload(blob, `${slugify(activeBoard.title) || 'outline'}.md`);
    audioEngine.play('chink');
    notify('Exported clean Markdown essay!', 'joy');
  };

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newBoardTitle.trim() || 'New Reading Outline';
    await createBoard(title);
    setNewBoardTitle('');
  };

  return (
    <section className="space-y-6 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">The Tabletop</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            Lay 5–12 cards side by side like Ryan Holiday &amp; Robert Greene — arrange an arc, write bridges, and export or print.
          </p>
        </div>

        <form onSubmit={(e) => void handleCreateBoard(e)} className="flex items-center gap-2">
          <input
            type="text"
            value={newBoardTitle}
            onChange={(e) => setNewBoardTitle(e.target.value)}
            placeholder="New outline name…"
            className="w-44 rounded-full border border-border bg-card px-3.5 py-1.5 font-note text-[16px] text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 font-sans text-xs font-medium text-paper hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> New Desk
          </button>
        </form>
      </div>

      {/* Board selector tabs */}
      {boards.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {boards.map((b) => {
            const selected = activeBoard?.id === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  audioEngine.play('plop');
                  setActiveBoardId(b.id);
                }}
                className={`rounded-full border px-3.5 py-1 font-note text-[17px] transition-colors ${
                  selected
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border bg-card text-ink-soft hover:border-accent/40'
                }`}
              >
                {b.title} <span className="ml-1 font-sans text-[10px] opacity-70">{b.items.length}</span>
              </button>
            );
          })}
        </div>
      )}

      {!activeBoard ? (
        <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
          <p className="font-hand text-3xl text-ink">Pull up a chair to an empty desk</p>
          <p className="mt-2 font-serif text-[16px] text-ink-soft">
            Create your first Tabletop board to connect favorite lines from different books into a letter, essay, or reflection.
          </p>
          <button
            type="button"
            onClick={() => void createBoard('On Friendship & Solitude')}
            className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2 font-sans text-xs font-medium text-paper"
          >
            <Plus className="h-3.5 w-3.5" /> Start First Tabletop
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active board header & tools */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
            <div className="min-w-[220px] flex-1 space-y-1">
              <input
                type="text"
                value={activeBoard.title}
                onChange={(e) => void updateBoard(activeBoard.id, { title: e.target.value })}
                className="w-full bg-transparent font-hand text-3xl text-ink focus:outline-none"
              />
              <input
                type="text"
                value={activeBoard.intro}
                onChange={(e) => void updateBoard(activeBoard.id, { intro: e.target.value })}
                placeholder="Optional opening note or theme for this essay…"
                className="w-full bg-transparent font-serif text-[15px] italic text-ink-soft placeholder:text-ink-muted/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 font-sans text-xs font-medium text-paper hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" /> Pin Cards
              </button>

              <div className="flex rounded-full border border-border bg-paper p-0.5">
                <button
                  type="button"
                  onClick={() => setLayout('row')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] ${
                    layout === 'row' ? 'bg-accent text-paper' : 'text-ink-soft'
                  }`}
                  title="Horizontal Tabletop Row"
                >
                  <Columns3 className="h-3 w-3" /> Row
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('outline')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] ${
                    layout === 'outline' ? 'bg-accent text-paper' : 'text-ink-soft'
                  }`}
                  title="Vertical Essay Outline"
                >
                  <LayoutList className="h-3 w-3" /> Outline
                </button>
              </div>

              <button
                type="button"
                disabled={boardEntries.length === 0}
                onClick={handleExportEssay}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-paper px-3 py-1.5 font-sans text-xs text-ink-soft hover:border-accent/40 hover:text-ink disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> Essay .md
              </button>

              <button
                type="button"
                disabled={boardEntries.length === 0}
                onClick={() =>
                  openPrintModal({
                    cards: boardEntries.map((e) => e.card),
                    title: activeBoard.title,
                  })
                }
                className="inline-flex items-center gap-1 rounded-full border border-border bg-paper px-3 py-1.5 font-sans text-xs text-ink-soft hover:border-accent/40 hover:text-ink disabled:opacity-40"
              >
                <Printer className="h-3.5 w-3.5" /> Print 4×6
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete Tabletop board "${activeBoard.title}"? Your cards stay safe.`)) {
                    void deleteBoard(activeBoard.id);
                  }
                }}
                className="rounded-full p-1.5 text-ink-muted hover:bg-rose-500/10 hover:text-rose-700"
                title="Delete board"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Drag-to-reorder card sequence */}
          {boardEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border py-14 text-center">
              <p className="font-hand text-2xl text-ink-muted">No cards pinned yet.</p>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="mt-3 rounded-full border border-accent/40 bg-accent-soft px-4 py-1.5 font-sans text-xs text-accent"
              >
                + Pin your first cards
              </button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={boardEntries.map((e) => e.item.id)}
                strategy={
                  layout === 'row' ? horizontalListSortingStrategy : verticalListSortingStrategy
                }
              >
                <div
                  className={
                    layout === 'row'
                      ? 'flex gap-4 overflow-x-auto pb-4 pt-1'
                      : 'mx-auto flex max-w-2xl flex-col gap-4'
                  }
                >
                  {boardEntries.map(({ item, card }, idx) => (
                    <SortableBoardCard
                      key={item.id}
                      item={item}
                      card={card}
                      layout={layout}
                      index={idx}
                      onBridgeChange={handleBridgeChange}
                      onRemove={(itemId) => {
                        const next = activeBoard.items
                          .filter((i) => i.id !== itemId)
                          .map((it, i) => ({ ...it, order: i }));
                        audioEngine.play('plop');
                        void updateBoard(activeBoard.id, { items: next });
                      }}
                      onOpenSource={(cid) => openBacktrack(cid)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      )}

      {/* Slide-over Pin Cards Picker */}
      <AnimatePresence>
        {pickerOpen && activeBoard && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPickerOpen(false)}
              className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-border bg-paper shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <h3 className="font-hand text-2xl text-ink">Pin Cards to Desk</h3>
                  <p className="font-sans text-[11px] text-ink-muted">{activeBoard.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="rounded-full p-2 text-ink-muted hover:bg-accent-soft hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="border-b border-border px-5 py-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="Search quotes, books, authors…"
                    className="w-full rounded-full border border-border bg-card py-1.5 pl-9 pr-3 font-serif text-[14.5px] text-ink focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {pickerCards.map((c) => {
                  const pinned = pinnedIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handlePinToggle(c.id)}
                      className={`block w-full rounded-xl border p-3.5 text-left transition-all stock-${c.stockColor} ${
                        pinned
                          ? 'border-accent ring-2 ring-accent/25'
                          : 'border-border hover:border-accent/45'
                      }`}
                    >
                      <p className="line-clamp-3 font-serif text-[15px] leading-relaxed text-ink">
                        “<FormattedQuote text={c.text} />”
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                        <span className="truncate">
                          <em>{c.bookTitle}</em> · {c.author}
                        </span>
                        <span className="font-sans font-medium text-accent">
                          {pinned ? 'Pinned ✓' : '+ Pin'}
                        </span>
                      </div>
                      {c.themes.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {c.themes.map((id) => {
                            const t = themes.find((th) => th.id === id);
                            return t ? (
                              <span key={id} className="font-note text-[13px] text-ink-soft">
                                #{t.name}
                              </span>
                            ) : null;
                          })}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}
