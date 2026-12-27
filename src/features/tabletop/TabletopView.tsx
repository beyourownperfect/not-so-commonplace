import { arrayMove } from '@dnd-kit/sortable';
import { useEffect, useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { DraftField } from '../../components/DraftField';
import { FormattedQuote } from '../../components/FormattedQuote';
import { db } from '../../db/database';
import type { BoardItem, Card, TabletopBoard } from '../../db/schema';
import { laidOver, slugify, uid } from '../../lib/text';
import { count, OWN_BOOK, sourceLine, visibleCards } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';
import { triggerDownload } from '../sync/backup';
import {
  chapterGaps,
  fieldId,
  firstWords,
  inOrder,
  movedNotes,
  renumber,
  withoutItems,
  type Entry,
  type Gap,
  type MovedNotes,
} from './boardItems';
import { recallClaim, rememberClaim } from './claims';
import { CardList } from './CardList';
import { ChapterSheet } from './ChapterSheet';
import { buildBoardEssayMarkdown } from './exportEssay';

/** The parts of a board that setting a card aside changes, and that Undo puts back. */
type Contents = Required<Pick<TabletopBoard, 'intro' | 'items' | 'aside'>>;
const contents = (b: TabletopBoard): Contents => ({ intro: b.intro, items: b.items, aside: b.aside ?? [] });

const claimOf = (b: TabletopBoard) => b.claim ?? recallClaim(b.id) ?? '';

function gapLine(gaps: Gap[]): string {
  const of = (kind: Gap['kind']) => gaps.filter((g) => g.kind === kind).length;
  const words = of('words');
  const joins = of('join');
  const parts = [
    of('claim') && 'the sentence above',
    words && `your words on ${count(words, 'card')}`,
    joins && count(joins, 'joining thought'),
  ].filter(Boolean) as string[];
  if (parts.length === 0) return 'No gaps left. Read it through as a chapter.';
  const last = parts.pop();
  return `Still to write: ${parts.length > 0 ? `${parts.join(', ')} and ${last}` : last}.`;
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
  const editCard = useAppStore((s) => s.editCard);
  const createManualCard = useAppStore((s) => s.createManualCard);
  const deleteBoard = useAppStore((s) => s.deleteBoard);
  const openPrintModal = useAppStore((s) => s.openPrintModal);
  const notify = useAppStore((s) => s.notify);
  const [reading, setReading] = useState(false);
  const [moved, setMoved] = useState<MovedNotes>({});
  const [setAside, setSetAside] = useState<{ before: Contents; after: Contents; hadNote: boolean } | null>(null);
  /** The box to bring into view and write in, once it is on screen. */
  const [target, setTarget] = useState<string | null>(null);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const entries = useMemo<Entry[]>(
    () =>
      inOrder(board.items).flatMap((item) => {
        const card = byId.get(item.cardId);
        return card ? [{ item, card }] : [];
      }),
    [board, byId],
  );
  const onTable = new Set(entries.map((e) => e.card.id));
  const aside = (board.aside ?? []).flatMap((id) => {
    const card = byId.get(id);
    return card && card.status !== 'trash' && !onTable.has(id) ? [card] : [];
  });
  const claim = claimOf(board);
  const gaps = chapterGaps(claim, entries);

  useEffect(() => {
    if (board.claim !== undefined) rememberClaim(board.id, board.claim);
  }, [board.id, board.claim]);

  useEffect(() => {
    if (!target || reading) return;
    const box = document.getElementById(target);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    box?.focus({ preventScroll: true });
    setTarget(null);
  }, [target, reading]);

  const nextGap = () => {
    // Words typed a moment ago may not be saved yet, so look at the boxes too
    const open = gaps.find((g) => {
      const box = document.getElementById(g.field);
      return !(box instanceof HTMLTextAreaElement && box.value.trim());
    });
    if (!open) return;
    setReading(false);
    setTarget(open.field);
  };

  const edit = (change: (stored: TabletopBoard) => Partial<TabletopBoard>) => {
    setSetAside(null);
    void editBoard(board.id, (b) => {
      const recalled = b.claim === undefined ? recallClaim(b.id) : undefined;
      return { ...(recalled !== undefined && { claim: recalled }), ...change(b) };
    });
  };

  const editItems = (change: (items: BoardItem[]) => BoardItem[]) =>
    edit((b) => {
      const items = renumber(change(inOrder(b.items)));
      const on = new Set(items.map((i) => i.cardId));
      setMoved((known) => movedNotes(b.items, items, known));
      return { items, ...(b.aside && { aside: b.aside.filter((id) => !on.has(id)) }) };
    });

  const settle = (itemId: string) => setMoved(({ [itemId]: _, ...rest }) => rest);

  const setBridge = (itemId: string, note: string, from: string) => {
    settle(itemId);
    edit((b) => ({
      items: b.items.map((i) => (i.id === itemId ? { ...i, bridgeNote: laidOver(i.bridgeNote, from, note) } : i)),
    }));
  };

  const move = (from: string, to: string) => {
    audioEngine.play('flip');
    editItems((items) => {
      const a = items.findIndex((i) => i.id === from);
      const b = items.findIndex((i) => i.id === to);
      return a < 0 || b < 0 ? items : arrayMove(items, a, b);
    });
  };

  const putOn = (cardId: string) => {
    audioEngine.play('chink');
    editItems((items) =>
      items.some((i) => i.cardId === cardId)
        ? items
        : [...items, { id: uid('bi'), cardId, bridgeNote: '', order: items.length }],
    );
  };

  const putAside = ({ item, card }: Entry) => {
    audioEngine.play('plop');
    void editBoard(board.id, (b) => {
      const before = contents(b);
      const after = {
        ...withoutItems(b, (i) => i.id === item.id),
        aside: [card.id, ...(b.aside ?? []).filter((id) => id !== card.id)],
      };
      const hadNote = Boolean(b.items.find((i) => i.id === item.id)?.bridgeNote.trim());
      setMoved((known) => movedNotes(b.items, after.items, known));
      setSetAside({ before, after, hadNote });
      return after;
    });
  };

  const undo = () => {
    if (!setAside) return;
    setSetAside(null);
    void editBoard(board.id, (b) => {
      // Anything written since would be lost, so leave the board alone
      if (JSON.stringify(contents(b)) !== JSON.stringify(setAside.after)) {
        notify('This chapter has changed since. The card is under Set aside.', 'warn');
        return null;
      }
      setMoved((known) => movedNotes(b.items, setAside.before.items, known));
      return setAside.before;
    });
  };

  const addThought = async (text: string) => {
    const card = await createManualCard({
      ...OWN_BOOK,
      text,
      kind: 'reflection',
      themes: [],
      stockColor: 'cream',
    });
    putOn(card.id);
  };

  const exportChapter = async () => {
    // Read what is stored, so words saved a moment ago are included
    const [fresh, freshCards] = await Promise.all([db.boards.get(board.id), db.cards.toArray()]);
    triggerDownload(
      new Blob([buildBoardEssayMarkdown({ ...(fresh ?? board), claim: claimOf(fresh ?? board) }, freshCards)], { type: 'text/markdown;charset=utf-8' }),
      `${slugify(board.title) || 'chapter'}.md`,
    );
    audioEngine.play('chink');
    notify('Chapter exported.', 'joy');
  };

  const writtenFor = (itemId: string) => {
    if (!(itemId in moved)) return undefined;
    if (moved[itemId] === null) return 'Written as your closing';
    const meant = byId.get(moved[itemId]!);
    return meant ? `Written to lead to “${firstWords(meant)}”` : 'Written for a card that is gone';
  };

  return (
    <>
      <section className="bg-teal text-white">
        <div className="wrap flex flex-col gap-5 pb-8 pt-7">
          <h1>
            <DraftField
              value={board.title}
              required
              maxLength={120}
              rows={board.title.length > 26 ? 2 : 1}
              aria-label="Title"
              onSave={(title) => edit(() => ({ title: title.replace(/\s+/g, ' ').trim() }))}
              className="title-xl block w-full resize-none bg-transparent max-sm:text-[26px]"
            />
          </h1>
          <label className="flex max-w-[820px] flex-col gap-1 text-base font-semibold">
            What I want to say, in one sentence
            <DraftField
              id={fieldId('claim')}
              value={claim}
              rows={claim.length > 60 ? 2 : 1}
              onSave={(next, from) => edit((b) => ({ claim: laidOver(claimOf(b), from, next) }))}
              className="block w-full resize-y border-0 border-b-2 border-white bg-transparent pb-2 pt-1 font-hand text-[21px] leading-[1.35] sm:text-[23px]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="text-[17px]">{entries.length === 0 ? 'Next, pick cards from the list below.' : gapLine(gaps)}</p>
            {entries.length > 0 && gaps.length > 0 && (
              <button type="button" onClick={nextGap} className="btn-sun">
                Take me to the next gap
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="on-color bg-stock-cream">
        <div className="wrap grid items-start gap-x-9 gap-y-8 pb-12 pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
          <div className="flex min-w-0 flex-col gap-7 lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto lg:p-1.5">
            <div className="flex flex-col gap-3">
              <h2 className="font-hand text-[26px]">On the table</h2>
              {setAside && (
                <div role="status" className="flex flex-wrap items-center gap-x-4 bg-white px-4 py-1 text-base">
                  <p>
                    Set aside.
                    {setAside.hadNote &&
                      ` Its note is kept, ${setAside.after.intro === setAside.before.intro ? 'after the card before it' : 'in your opening'}.`}
                  </p>
                  <button type="button" onClick={undo} className="btn-text">
                    Undo
                  </button>
                </div>
              )}
              {entries.length > 0 && (
                <CardList
                  entries={entries}
                  onMove={move}
                  onAside={putAside}
                  onOpen={(itemId) => {
                    setReading(false);
                    setTarget(fieldId('words', itemId));
                  }}
                />
              )}
              <AddThought onAdd={(text) => void addThought(text)} />
            </div>

            {aside.length > 0 && (
              <div className="flex flex-col gap-3">
                <h2 className="font-hand text-[26px]">Set aside</h2>
                {aside.map((card) => (
                  <div key={card.id} className="border-2 border-ink px-4 pt-3">
                    <p className="line-clamp-2 text-base leading-snug">
                      <FormattedQuote text={card.text} />
                    </p>
                    <div className="flex flex-wrap gap-x-5">
                      <button type="button" onClick={() => putOn(card.id)} className="btn-text text-[15px]">
                        Put back
                      </button>
                      <button
                        type="button"
                        onClick={() => edit((b) => ({ aside: (b.aside ?? []).filter((id) => id !== card.id) }))}
                        className="btn-text text-[15px]"
                      >
                        Take off the table
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <ChapterSheet
            intro={board.intro}
            claim={claim}
            entries={entries}
            reading={reading}
            onReading={setReading}
            writtenFor={writtenFor}
            onSettle={settle}
            onIntro={(next, from) => edit((b) => ({ intro: laidOver(b.intro, from, next) }))}
            onBridge={setBridge}
            onWords={(id, next, from) => {
              setSetAside(null);
              void editCard(id, (c) => ({ reflection: laidOver(c.reflection, from, next) }));
            }}
            onThought={(id, next, from) => {
              setSetAside(null);
              void editCard(id, (c) => ({ text: laidOver(c.text, from, next) }));
            }}
            onExport={() => void exportChapter()}
            onPrint={() => openPrintModal({ cards: entries.map((e) => e.card), title: board.title })}
            onDelete={() => {
              if (window.confirm(`Delete “${board.title}”? The cards themselves stay.`)) {
                void deleteBoard(board.id);
              }
            }}
          />
        </div>
      </section>

      <MoreCards
        cards={visibleCards(cards, books).filter(
          (c) => c.status === 'kept' && !onTable.has(c.id) && !aside.includes(c),
        )}
        lead={entries.flatMap((e) => e.card.themes)}
        onAdd={(card) => putOn(card.id)}
      />
    </>
  );
}

function AddThought({ onAdd }: { onAdd: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-line w-full">
        Add a thought of my own
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText('');
        setOpen(false);
      }}
      className="flex flex-col gap-2 bg-white p-4"
    >
      <label className="text-base font-semibold">
        A thought of my own
        <textarea
          autoFocus
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="field mt-1.5 resize-y py-2 font-normal"
        />
      </label>
      <div className="flex flex-wrap items-center gap-x-5">
        <button type="submit" disabled={!text.trim()} className="btn-dark">
          Put on the table
        </button>
        <button
          type="button"
          onClick={() => {
            setText('');
            setOpen(false);
          }}
          className="btn-text"
        >
          Cancel
        </button>
      </div>
    </form>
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
