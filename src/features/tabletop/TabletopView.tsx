import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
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
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { DraftField } from '../../components/DraftField';
import { FormattedQuote } from '../../components/FormattedQuote';
import { db } from '../../db/database';
import type { BoardItem, Card, TabletopBoard } from '../../db/schema';
import { slugify, uid } from '../../lib/text';
import { count, sourceLine, visibleCards } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';
import { triggerDownload } from '../sync/backup';
import { inOrder, movedNotes, renumber, withoutItems, type MovedNotes } from './boardItems';
import { buildBoardEssayMarkdown } from './exportEssay';

interface Entry {
  item: BoardItem;
  card: Card;
}

export function TabletopView() {
  const boards = useAppStore((s) => s.boards);
  const activeId = useAppStore((s) => s.activeBoardId);
  const go = useAppStore((s) => s.go);
  const createBoard = useAppStore((s) => s.createBoard);
  const [title, setTitle] = useState('');
  const board = boards.find((b) => b.id === activeId) ?? boards[0];

  const start = async (name: string) => {
    const made = await createBoard(name.slice(0, 120));
    setTitle('');
    go('tabletop', { board: made.id });
  };

  const newTable = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) void start(title);
      }}
      className="flex w-full max-w-[420px] items-end gap-3"
    >
      <label className="flex-1 text-base font-semibold">
        Name a new chapter
        <input
          type="text"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 block min-h-[44px] w-full border-0 border-b-2 border-current bg-transparent text-[17px] font-normal"
        />
      </label>
      <button type="submit" disabled={!title.trim()} className="btn-sun">
        Start
      </button>
    </form>
  );

  if (!board) {
    return (
      <section className="bg-teal text-white">
        <div className="wrap flex min-h-[60vh] flex-col items-start justify-center gap-6 py-16">
          <h1 className="title-xl">The Tabletop</h1>
          <p className="max-w-[560px] text-[18px] leading-normal">
            Lay related cards side by side, put them in order, and write the thoughts that join
            them. That is the first draft of a chapter.
          </p>
          {newTable}
        </div>
      </section>
    );
  }

  return (
    <>
      <Board key={board.id} board={board} />
      <section className="border-t-2 border-ink">
        <div className="wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-6 pb-14 pt-8">
          <div className="flex flex-col gap-3">
            <h2 className="font-hand text-[24px]">Your chapters</h2>
            <div className="flex flex-wrap gap-2">
              {boards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={b.id === board.id}
                  onClick={() => go('tabletop', { board: b.id })}
                  className={`min-h-[44px] rounded-full border-2 border-ink px-4 text-left text-base font-semibold ${
                    b.id === board.id ? 'bg-ink text-paper' : ''
                  }`}
                >
                  {b.title}, {count(b.items.length, 'card')}
                </button>
              ))}
            </div>
          </div>
          {newTable}
        </div>
      </section>
    </>
  );
}

function Board({ board }: { board: TabletopBoard }) {
  const books = useAppStore((s) => s.books);
  const cards = useAppStore((s) => s.cards);
  const editBoard = useAppStore((s) => s.editBoard);
  const deleteBoard = useAppStore((s) => s.deleteBoard);
  const openPrintModal = useAppStore((s) => s.openPrintModal);
  const notify = useAppStore((s) => s.notify);
  const [chapter, setChapter] = useState(false);
  const [moved, setMoved] = useState<MovedNotes>({});
  const [removed, setRemoved] = useState<{
    before: Pick<TabletopBoard, 'intro' | 'items'>;
    after: Pick<TabletopBoard, 'intro' | 'items'>;
    hadNote: boolean;
  } | null>(null);

  const entries = useMemo<Entry[]>(() => {
    const byId = new Map(cards.map((c) => [c.id, c]));
    return inOrder(board.items).flatMap((item) => {
      const card = byId.get(item.cardId);
      return card ? [{ item, card }] : [];
    });
  }, [board, cards]);

  const editItems = (change: (items: BoardItem[]) => BoardItem[]) => {
    setRemoved(null);
    return editBoard(board.id, (b) => {
      const items = renumber(change(inOrder(b.items)));
      setMoved((known) => movedNotes(b.items, items, known));
      return { items };
    });
  };

  const settle = (itemId: string) => setMoved(({ [itemId]: _, ...rest }) => rest);

  const setBridge = (itemId: string, bridgeNote: string) => {
    settle(itemId);
    setRemoved(null);
    void editBoard(board.id, (b) => ({
      items: b.items.map((i) => (i.id === itemId ? { ...i, bridgeNote } : i)),
    }));
  };

  const move = (from: string, to: string) => {
    audioEngine.play('flip');
    void editItems((items) => {
      const a = items.findIndex((i) => i.id === from);
      const b = items.findIndex((i) => i.id === to);
      return a < 0 || b < 0 ? items : arrayMove(items, a, b);
    });
  };

  const remove = (itemId: string) => {
    audioEngine.play('plop');
    void editBoard(board.id, (b) => {
      const before = { intro: b.intro, items: b.items };
      const after = withoutItems(b, (i) => i.id === itemId);
      const hadNote = Boolean(b.items.find((i) => i.id === itemId)?.bridgeNote.trim());
      setMoved((known) => movedNotes(b.items, after.items, known));
      setRemoved({ before, after, hadNote });
      return after;
    });
  };

  const undoRemove = () => {
    if (!removed) return;
    setRemoved(null);
    void editBoard(board.id, (b) => {
      // Anything written since would be lost, so leave the board alone
      if (JSON.stringify({ intro: b.intro, items: b.items }) !== JSON.stringify(removed.after)) {
        notify('This chapter has changed since, so put the card back from the list below.', 'warn');
        return null;
      }
      setMoved((known) => movedNotes(b.items, removed.before.items, known));
      return removed.before;
    });
  };

  const exportChapter = async () => {
    // Read what is stored, so words saved a moment ago are included
    const fresh = (await db.boards.get(board.id)) ?? board;
    triggerDownload(
      new Blob([buildBoardEssayMarkdown(fresh, cards)], { type: 'text/markdown;charset=utf-8' }),
      `${slugify(fresh.title) || 'chapter'}.md`,
    );
    audioEngine.play('chink');
    notify('Chapter exported.', 'joy');
  };

  const onTable = new Set(entries.map((e) => e.card.id));
  const tab = 'min-h-[44px] rounded-full px-4 text-base font-semibold sm:px-5';

  return (
    <>
      <section className="bg-teal text-white">
        <div className="wrap flex flex-col gap-6 pb-10 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3.5">
            <h1 className="min-w-0 flex-[1_1_320px]">
              <DraftField
                value={board.title}
                required
                maxLength={120}
                rows={board.title.length > 26 ? 2 : 1}
                aria-label="Title"
                onSave={(title) => void editBoard(board.id, () => ({ title: title.replace(/\s+/g, ' ').trim() }))}
                className="title-xl block w-full resize-none bg-transparent max-sm:text-[26px]"
              />
            </h1>
            <div role="group" aria-label="View" className="flex rounded-full border-2 border-white p-[3px]">
              {[
                { on: !chapter, label: 'On the table', set: false },
                { on: chapter, label: 'As a chapter', set: true },
              ].map((v) => (
                <button
                  key={v.label}
                  type="button"
                  aria-pressed={v.on}
                  onClick={() => setChapter(v.set)}
                  className={`${tab} ${v.on ? 'bg-white text-pine' : ''}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {removed && (
            <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[17px]">
              <p>
                Card removed.
                {removed.hadNote &&
                  ` Its note is kept, ${removed.after.intro === removed.before.intro ? 'after the card before it' : 'in your opening'}.`}
              </p>
              <button type="button" onClick={undoRemove} className="btn-text">
                Undo
              </button>
            </div>
          )}

          {entries.length === 0 ? (
            <p className="max-w-[560px] py-6 text-[18px] leading-normal">
              Nothing on this table yet. Pick cards from the list below, then write what joins them.
            </p>
          ) : chapter ? (
            <Chapter
              board={board}
              entries={entries}
              onIntro={(intro) => {
                setRemoved(null);
                void editBoard(board.id, () => ({ intro }));
              }}
              onBridge={setBridge}
              onExport={() => void exportChapter()}
              onPrint={() => openPrintModal({ cards: entries.map((e) => e.card), title: board.title })}
            />
          ) : (
            <>
              <p className="max-w-[640px] text-[17px] leading-normal">
                Drag the cards into the order of your argument. Between each pair, write the thought
                that carries you across.
              </p>
              <Table
                entries={entries}
                onMove={move}
                onBridge={setBridge}
                moved={moved}
                onSettle={settle}
                onRemove={remove}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Delete “${board.title}”? The cards themselves stay.`)) {
                void deleteBoard(board.id);
              }
            }}
            className="btn-text self-start"
          >
            Delete this chapter
          </button>
        </div>
      </section>
      <MoreCards
        cards={visibleCards(cards, books).filter((c) => c.status === 'kept' && !onTable.has(c.id))}
        lead={entries.flatMap((e) => e.card.themes)}
        onAdd={(card) => {
          audioEngine.play('chink');
          void editItems((items) =>
            items.some((i) => i.cardId === card.id)
              ? items
              : [...items, { id: uid('bi'), cardId: card.id, bridgeNote: '', order: items.length }],
          );
        }}
      />
    </>
  );
}

function Table({
  entries,
  onMove,
  onBridge,
  onRemove,
  moved,
  onSettle,
}: {
  entries: Entry[];
  onMove: (from: string, to: string) => void;
  onBridge: (itemId: string, note: string) => void;
  onRemove: (itemId: string) => void;
  moved: MovedNotes;
  onSettle: (itemId: string) => void;
}) {
  const cards = useAppStore((s) => s.cards);
  const writtenFor = (itemId: string) => {
    if (!(itemId in moved)) return undefined;
    const meant = cards.find((c) => c.id === moved[itemId]);
    if (!meant) return moved[itemId] ? 'Written for a card that is gone' : 'Written as your closing';
    const words = meant.text.replace(/==|__/g, '').split(/\s+/);
    return `Written to lead to “${words.slice(0, 5).join(' ')}${words.length > 5 ? '…' : ''}”`;
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={entries.map((e) => e.item.id)} strategy={horizontalListSortingStrategy}>
        <div className="-mx-5 overflow-x-auto px-5 pb-3 sm:mx-0 sm:px-0">
          <div className="flex min-h-[340px] w-max items-stretch">
            {entries.map(({ item, card }, i) => (
              <TableCard
                key={item.id}
                item={item}
                card={card}
                before={entries[i - 1]?.item.id}
                after={entries[i + 1]?.item.id}
                onMove={onMove}
                onBridge={onBridge}
                onRemove={onRemove}
                writtenFor={writtenFor(item.id)}
                onSettle={onSettle}
              />
            ))}
          </div>
        </div>
      </SortableContext>
    </DndContext>
  );
}

function TableCard({
  item,
  card,
  before,
  after,
  onMove,
  onBridge,
  onRemove,
  writtenFor,
  onSettle,
}: Entry & {
  before?: string;
  after?: string;
  onMove: (from: string, to: string) => void;
  onBridge: (itemId: string, note: string) => void;
  onRemove: (itemId: string) => void;
  /** Set when the note was written before the cards around it changed. */
  writtenFor?: string;
  onSettle: (itemId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const small =
    'min-h-[44px] min-w-[44px] text-[15px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40';
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 5 : undefined }}
      className="relative flex items-center"
    >
      <article
        className={`stock-${card.stockColor} flex h-full w-[256px] flex-col gap-3 px-5 pb-2 pt-2 ${
          isDragging ? 'shadow-2xl' : ''
        }`}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label="Move this card"
          className="-mx-5 flex min-h-[44px] cursor-grab touch-none items-center justify-center active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="h-5 w-5 rotate-90" />
        </button>
        <p
          tabIndex={card.text.length > 260 ? 0 : undefined}
          className="max-h-[270px] overflow-y-auto font-hand text-[19px] leading-[1.38]"
        >
          <FormattedQuote text={card.text} />
        </p>
        <p className="text-[15px] leading-snug">{sourceLine(card)}</p>
        {card.reflection && <p className="line-clamp-4 border-t-2 border-ink pt-2 text-base">{card.reflection}</p>}
        <div className="mt-auto flex justify-between">
          <button type="button" disabled={!before} onClick={() => before && onMove(item.id, before)} className={small}>
            Earlier
          </button>
          <button type="button" onClick={() => onRemove(item.id)} className={small}>
            Remove
          </button>
          <button type="button" disabled={!after} onClick={() => after && onMove(item.id, after)} className={small}>
            Later
          </button>
        </div>
      </article>
      <div className="relative flex w-[184px] items-center justify-center">
        <span
          aria-hidden="true"
          className={`absolute left-0 top-1/2 h-1 bg-sun ${after ? 'right-0' : 'right-1/2'}`}
        />
        <div className="relative w-[152px] bg-white text-[14px] text-pine">
          <label className="flex flex-col font-bold">
            <span className="px-3 pt-2.5">{after ? 'What joins them' : 'Closing thought'}</span>
            <DraftField
              value={item.bridgeNote}
              rows={4}
              onSave={(note) => onBridge(item.id, note)}
              className="w-full resize-y bg-transparent px-3 pb-3 pt-1 text-base font-medium leading-[1.4]"
            />
          </label>
          {writtenFor && (
            <div className="bg-blush px-3 pt-2 leading-snug">
              <p>{writtenFor}. Does it still fit?</p>
              <button type="button" onClick={() => onSettle(item.id)} className="btn-text text-[14px]">
                It fits
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Chapter({
  board,
  entries,
  onIntro,
  onBridge,
  onExport,
  onPrint,
}: {
  board: TabletopBoard;
  entries: Entry[];
  onIntro: (intro: string) => void;
  onBridge: (itemId: string, note: string) => void;
  onExport: () => void;
  onPrint: () => void;
}) {
  const prose =
    'block w-full resize-y border-l-4 border-sun bg-transparent pl-4 text-[19px] font-normal leading-[1.6] sm:text-[20px]';
  const rows = (text: string) => Math.max(2, Math.ceil(text.length / 62) + text.split('\n').length - 1);
  return (
    <article className="on-color mx-auto flex w-full max-w-[760px] flex-col gap-5 bg-white px-5 py-7 sm:p-14">
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        Your opening
        <DraftField value={board.intro} rows={rows(board.intro)} onSave={onIntro} className={prose} />
      </label>
      {entries.map(({ item, card }, i) => (
        <div key={item.id} className="flex flex-col gap-5">
          {card.reflection.trim() && (
            <div className="flex flex-col gap-1.5">
              <p className="text-[15px] font-semibold">In your words</p>
              <p className="whitespace-pre-line text-[19px] leading-[1.6] sm:text-[20px]">{card.reflection}</p>
            </div>
          )}
          <blockquote className="flex flex-col gap-1.5 sm:ml-7">
            <p className="font-hand text-[20px] leading-[1.4] sm:text-[22px]">
              <FormattedQuote text={card.text} />
            </p>
            <footer className="text-[15px]">{sourceLine(card)}</footer>
          </blockquote>
          <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
            {i === entries.length - 1 ? 'Your closing' : 'What joins this to the next'}
            <DraftField
              value={item.bridgeNote}
              rows={rows(item.bridgeNote)}
              onSave={(note) => onBridge(item.id, note)}
              className={prose}
            />
          </label>
        </div>
      ))}
      <div className="flex flex-wrap gap-3 pt-2">
        <button type="button" onClick={onExport} className="btn-red">
          Export the chapter
        </button>
        <button type="button" onClick={onPrint} className="btn-line">
          Print the cards, 4 by 6
        </button>
      </div>
    </article>
  );
}

function MoreCards({
  cards,
  lead,
  onAdd,
}: {
  cards: Card[];
  /** Theme ids already on the table: cards sharing them come first. */
  lead: string[];
  onAdd: (card: Card) => void;
}) {
  const themes = useAppStore((s) => s.themes);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(6);
  const q = query.trim().toLowerCase();
  const name = (id: string) => themes.find((t) => t.id === id)?.name;
  const fit = (c: Card) => c.themes.filter((t) => lead.includes(t)).length;
  const found = cards
    .filter((c) =>
      `${c.text} ${c.bookTitle} ${c.author} ${c.reflection} ${c.themes.map(name).join(' ')}`
        .toLowerCase()
        .includes(q),
    )
    .sort((a, b) => fit(b) - fit(a));
  return (
    <section className="wrap flex flex-col gap-5 pb-12 pt-9">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2 className="title-lg">More cards for this table</h2>
        <label className="w-full max-w-[340px] text-base font-semibold">
          Find a card by word, theme or book
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="field mt-1.5 font-normal"
          />
        </label>
      </div>
      {found.length === 0 && (
        <p className="text-[17px]">
          {q ? 'No filed card matches that.' : 'Every filed card is on the table. Sort more at the Desk.'}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {found.slice(0, shown).map((c) => {
          const on = c.themes.map(name).filter(Boolean).join(' and ');
          return (
            <div key={c.id} className={`stock-${c.stockColor} flex flex-col gap-2.5 px-[18px] pb-3 pt-[18px]`}>
              <p className="line-clamp-6 font-hand text-[17px] leading-[1.4]">
                <FormattedQuote text={c.text} />
              </p>
              <p className="text-[15px]">
                {sourceLine(c)}
                {on && `. On ${on}`}
              </p>
              <button type="button" onClick={() => onAdd(c)} className="btn-dark mt-auto self-start text-[15px]">
                Put on the table
              </button>
            </div>
          );
        })}
      </div>
      {found.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + 9)} className="btn-line self-start">
          Show more cards
        </button>
      )}
    </section>
  );
}
