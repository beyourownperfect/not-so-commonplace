import { Check, Highlighter, Plus, Star, Underline } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { themeArt } from '../../art/covers';
import { audioEngine } from '../../audio/engine';
import { Cover } from '../../components/Cover';
import { FormattedQuote, stripInlineMarkers } from '../../components/FormattedQuote';
import {
  CARD_KIND_META,
  STOCK_COLOR_META,
  type Card,
  type CardKind,
  type CardStockColor,
} from '../../db/schema';
import { count, inReadingOrder, readProgress, sourceLine, visibleCards } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';
import { clearDeskDraft, filingPatch, openDeskForm, saveDeskDraft, type DeskForm } from './deskDrafts';

const BATCH = 10;
const KINDS = Object.keys(CARD_KIND_META) as CardKind[];
const COLORS = Object.keys(STOCK_COLOR_META) as CardStockColor[];
const FIRST_THEMES = ['Loneliness', 'Friendship', 'Life', 'Courage', 'Wisdom', 'Happiness'];

interface Done {
  message: string;
  undo?: () => void;
}

export function SortingDeskView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const keepCard = useAppStore((s) => s.keepCard);
  const updateCard = useAppStore((s) => s.updateCard);
  const moveToTrash = useAppStore((s) => s.moveToTrash);

  const [bookId, setBookId] = useState('all');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [handled, setHandled] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const busy = useRef(false);

  const waiting = useMemo(
    () => visibleCards(cards, books).filter((c) => c.status === 'inbox').sort(inReadingOrder),
    [cards, books],
  );
  const waitingBooks = useMemo(
    () => books.filter((b) => waiting.some((c) => c.bookId === b.id)),
    [books, waiting],
  );
  const inBook = waiting.some((c) => c.bookId === bookId);
  const pile = inBook ? waiting.filter((c) => c.bookId === bookId) : waiting;
  const later = new Set(skipped);
  const queue = [
    ...pile.filter((c) => !later.has(c.id)),
    ...skipped.flatMap((id) => pile.find((c) => c.id === id) ?? []),
  ];
  const current = queue[0] ?? null;

  const [batch, setBatch] = useState(() => Math.min(BATCH, waiting.length));
  const startBatch = () => {
    setHandled(0);
    setBatch(Math.min(BATCH, waiting.length));
    setDone(null);
  };

  const step = async (work: () => Promise<Done>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await work();
      setDone(result);
      setHandled((n) => n + 1);
      window.scrollTo({ top: 0 });
    } finally {
      busy.current = false;
    }
  };

  const file = (card: Card, form: DeskForm) =>
    step(async () => {
      await keepCard(card.id, filingPatch(card, form, new Set(themes.map((t) => t.id))));
      clearDeskDraft(card.id);
      const names = themes.filter((t) => form.themes.includes(t.id)).map((t) => t.name);
      return { message: `Filed on ${names.join(' and ')}.` };
    });

  const letGo = (card: Card) =>
    step(async () => {
      await moveToTrash(card.id);
      return {
        message: 'Let go.',
        undo: () => {
          void updateCard(card.id, { status: 'inbox', deletedAt: undefined });
          setHandled((n) => Math.max(0, n - 1));
          setDone(null);
        },
      };
    });

  const setAside = (card: Card) =>
    step(async () => {
      audioEngine.play('flip');
      setSkipped((ids) => [...ids.filter((id) => id !== card.id), card.id]);
      return { message: 'Back in the stack for later.' };
    });

  if (!current || (batch > 0 && handled >= batch)) {
    return <DeskPause sorted={handled} waiting={waiting.length} onMore={startBatch} />;
  }

  return (
    <>
      {waitingBooks.length > 1 && (
        <div className="wrap pb-3 pt-1">
          <label className="flex flex-wrap items-center gap-x-3 text-base font-semibold">
            Sort from
            <select
              value={inBook ? bookId : 'all'}
              onChange={(e) => setBookId(e.target.value)}
              className="min-h-[44px] max-w-full border-0 border-b-2 border-ink bg-paper font-normal"
            >
              <option value="all">every book</option>
              {waitingBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <DeskCard
        key={current.id}
        card={current}
        position={`${Math.min(handled + 1, Math.max(batch, 1))} of ${Math.max(batch, 1)}`}
        waiting={waiting.length}
        done={done}
        onFile={file}
        onLetGo={letGo}
        onLater={queue.length > 1 ? setAside : undefined}
      />
    </>
  );
}

function DeskPause({
  sorted,
  waiting,
  onMore,
}: {
  sorted: number;
  waiting: number;
  onMore: () => void;
}) {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const go = useAppStore((s) => s.go);
  const openImport = useAppStore((s) => s.setImportModalOpen);
  const { readyTheme } = readProgress(cards, books, themes);
  const anyFiled = visibleCards(cards, books).some((c) => c.status === 'kept');
  return (
    <section className="bg-teal text-white">
      <div className="wrap flex min-h-[60vh] flex-col items-start justify-center gap-5 py-16">
        <h1 className="title-xl">
          {sorted > 0 ? `That is ${count(sorted, 'quote')} looked at.` : 'The Desk is clear.'}
        </h1>
        <p className="max-w-[560px] text-[18px] leading-normal">
          {waiting > 0
            ? 'A good place to stop. The rest will wait for you.'
            : 'When you add a book, its highlights wait here for you to sort.'}
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {anyFiled ? (
            <button type="button" onClick={() => go('shuffle')} className="btn-sun">
              See a quote again
            </button>
          ) : (
            <button type="button" onClick={() => openImport(true)} className="btn-sun">
              Add a book
            </button>
          )}
          {waiting > 0 && (
            <button type="button" onClick={onMore} className="btn-text">
              Sort {Math.min(BATCH, waiting)} more
            </button>
          )}
          {readyTheme && (
            <button
              type="button"
              onClick={() => go('themes', { theme: readyTheme.id })}
              className="btn-text"
            >
              Write from {readyTheme.name}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function DeskCard({
  card,
  position,
  waiting,
  done,
  onFile,
  onLetGo,
  onLater,
}: {
  card: Card;
  position: string;
  waiting: number;
  done: Done | null;
  onFile: (card: Card, form: DeskForm) => Promise<void>;
  onLetGo: (card: Card) => Promise<void>;
  onLater?: (card: Card) => Promise<void>;
}) {
  const themes = useAppStore((s) => s.themes);
  const addTheme = useAppStore((s) => s.addTheme);
  const [form, setForm] = useState(() => openDeskForm(card));
  const [newTheme, setNewTheme] = useState('');

  const change = useCallback(
    (patch: Partial<DeskForm>) =>
      setForm((f) => {
        const next = { ...f, ...patch };
        saveDeskDraft(card.id, next);
        return next;
      }),
    [card.id],
  );

  // Follow the stored passage, so a repair made while this card is open is not filed over
  useEffect(() => {
    setForm((f) => (f.textFrom === card.text ? f : { ...f, text: null, textFrom: card.text }));
  }, [card.text]);

  const chosen = themes.filter((t) => form.themes.includes(t.id));
  const ready = chosen.length > 0;

  const toggleTheme = (id: string) => {
    audioEngine.play('plop');
    change({
      themes: form.themes.includes(id) ? form.themes.filter((t) => t !== id) : [...form.themes, id],
    });
  };
  const createTheme = async (name: string) => {
    if (!name.trim()) return;
    const theme = await addTheme(name.slice(0, 60), form.stockColor);
    setNewTheme('');
    if (!form.themes.includes(theme.id)) change({ themes: [...form.themes, theme.id] });
  };

  // 1 to 4 choose the kind and Ctrl+Enter files. Nothing else, so a stray key cannot lose a card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useAppStore.getState();
      if (s.importModalOpen || s.settingsModalOpen || s.syncWizardOpen || s.backtrackCardId) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (!ready) return;
        e.preventDefault();
        void onFile(card, form);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '')) return;
      const kind = KINDS[Number(e.key) - 1];
      if (kind) change({ kind });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, form, ready, change, onFile]);

  const text = form.text ?? card.text;
  const length = stripInlineMarkers(text).length;
  const size =
    length < 90
      ? 'text-[26px] sm:text-[31px] leading-[1.32]'
      : length < 260
        ? 'text-[22px] sm:text-[25px] leading-[1.38]'
        : 'text-[19px] sm:text-[20px] leading-[1.45]';

  return (
    <div className="flex flex-col lg:min-h-[calc(100vh-84px)] lg:flex-row lg:items-stretch">
      <section className="min-w-0 bg-teal text-white lg:flex-[1_1_46%]">
        <div className="flex h-full flex-col gap-5 px-5 pb-6 pt-5 sm:px-8 lg:ml-auto lg:max-w-[600px] lg:px-10 lg:pt-8">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="font-hand text-[26px] leading-tight sm:text-[36px]">The Desk</h1>
            <span className="text-[17px]">{position}</span>
          </div>
          {done && (
            <p role="status" className="-my-2 flex min-h-[44px] items-center gap-4 text-[17px] font-semibold text-sun">
              {done.message}
              {done.undo && (
                <button type="button" onClick={done.undo} className="btn-text">
                  Undo
                </button>
              )}
            </p>
          )}
          <div className={`stock-${form.stockColor} flex flex-col gap-3.5 p-5 sm:p-8 lg:min-h-[440px]`}>
            <blockquote className={`font-hand [overflow-wrap:anywhere] ${size}`}>
              <FormattedQuote text={text} />
            </blockquote>
            <div className="flex items-start justify-between gap-3">
              <p className="text-base">{sourceLine(card)}</p>
              <button
                type="button"
                aria-label="Favorite"
                aria-pressed={form.favorite}
                onClick={() => {
                  audioEngine.play(form.favorite ? 'plop' : 'favorite');
                  change({ favorite: !form.favorite });
                }}
                className="-my-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
              >
                <Star className={`h-5 w-5 ${form.favorite ? 'fill-current' : ''}`} />
              </button>
            </div>
            <PassageEditor text={text} edited={form.text !== null} onChange={(t) => change({ text: t })} />
            <label className="mt-auto border-t-2 border-ink pt-4 font-hand text-[20px]">
              Now say it your way
              <textarea
                rows={3}
                value={form.reflection}
                onChange={(e) => change({ reflection: e.target.value })}
                placeholder="Write it as if you were explaining it to a friend"
                className="mt-1.5 block w-full resize-y bg-transparent font-sans text-[18px] leading-normal placeholder:text-ink-muted sm:text-[19px]"
              />
            </label>
          </div>
          <p className="text-base">{count(waiting, 'quote')} waiting in all.</p>
        </div>
      </section>

      <section className="min-w-0 lg:flex-[1_1_54%]">
        <div className="flex h-full flex-col gap-7 px-5 pt-6 sm:px-8 lg:max-w-[660px] lg:px-12 lg:pb-8 lg:pt-8">
          <div className="flex flex-col gap-3">
            <h2 className="font-hand text-[23px] leading-tight">What do you like about it?</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {KINDS.map((k) => {
                const on = form.kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      audioEngine.play('plop');
                      change({ kind: k });
                    }}
                    className={`flex min-h-[64px] flex-col gap-0.5 border-2 border-ink px-3 py-2.5 text-left sm:px-4 ${
                      on ? 'bg-ink text-paper' : ''
                    }`}
                  >
                    <span className="text-[17px] font-bold">{CARD_KIND_META[k].shortLabel}</span>
                    <span className="text-[15px] leading-snug">{CARD_KIND_META[k].hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="font-hand text-[23px] leading-tight">Which themes does it belong to?</h2>
            {themes.length > 0 ? (
              <div className="-mx-5 grid auto-cols-[92px] grid-flow-col gap-3.5 overflow-x-auto px-5 py-1.5 sm:mx-0 sm:grid-flow-row sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))] sm:overflow-visible sm:px-1">
                {themes.map((t) => {
                  const on = form.themes.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleTheme(t.id)}
                      className="flex min-w-0 flex-col gap-1.5 text-left"
                    >
                      <span className={`relative block ${on ? 'shadow-[0_0_0_4px_#B5321A]' : ''}`}>
                        <Cover art={themeArt(t.name)} ratio="aspect-[4/5]" />
                        {on && (
                          <span className="absolute bottom-1.5 right-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-brick text-white">
                            <Check aria-hidden="true" className="h-4 w-4" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className="text-[14px] font-semibold leading-tight [overflow-wrap:anywhere]">
                        {t.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-base">A theme is a cover you file quotes under. Start with one of these, or name your own.</p>
                <div className="flex flex-wrap gap-2">
                  {FIRST_THEMES.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => void createTheme(name)}
                      className="min-h-[44px] rounded-full border-2 border-ink px-4 text-base font-semibold"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void createTheme(newTheme);
              }}
              className="flex max-w-[360px] items-end gap-2"
            >
              <input
                type="text"
                aria-label="New theme"
                value={newTheme}
                maxLength={60}
                onChange={(e) => setNewTheme(e.target.value)}
                placeholder="Name a new theme"
                className="min-h-[44px] w-full border-0 border-b-2 border-ink bg-transparent text-[17px] placeholder:text-ink-muted"
              />
              <button
                type="submit"
                disabled={!newTheme.trim()}
                className="inline-flex min-h-[44px] items-center gap-1 px-2 text-base font-semibold disabled:opacity-40"
              >
                <Plus aria-hidden="true" className="h-4 w-4" /> Add
              </button>
            </form>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="font-hand text-[23px] leading-tight">What color is the card?</h2>
            <div className="flex flex-wrap gap-x-4 gap-y-2 px-1.5">
              {COLORS.map((c) => {
                const on = form.stockColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      audioEngine.play('plop');
                      change({ stockColor: c });
                    }}
                    className="flex flex-col items-center gap-2 pt-1.5 text-[14px] font-semibold"
                  >
                    <span
                      className="h-10 w-10 rounded-full"
                      style={{
                        background: STOCK_COLOR_META[c].swatch,
                        boxShadow: on
                          ? '0 0 0 3px var(--bg-paper), 0 0 0 6px var(--ink)'
                          : '0 0 0 1px var(--ink)',
                      }}
                    />
                    {STOCK_COLOR_META[c].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sticky bottom-[var(--tabbar)] z-10 -mx-5 mt-auto flex flex-col gap-2 border-t-2 border-ink bg-paper px-5 py-3 sm:-mx-8 sm:px-8 lg:static lg:mx-0 lg:border-0 lg:px-0">
            <p className={`text-base ${ready ? '' : 'font-semibold'}`}>
              {ready ? `On ${chosen.map((t) => t.name).join(' and ')}` : 'Pick at least one theme to file it'}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!ready}
                onClick={() => void onFile(card, form)}
                className="btn-red flex-[1.5] sm:flex-none"
              >
                File the card
              </button>
              {onLater && (
                <button type="button" onClick={() => void onLater(card)} className="btn-line flex-1 px-3 sm:flex-none sm:px-[22px]">
                  Later
                </button>
              )}
              <button type="button" onClick={() => void onLetGo(card)} className="btn-line flex-1 whitespace-nowrap px-3 sm:flex-none sm:px-[22px]">
                Let it go
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Changing the author's words is a separate, closed-by-default step. */
function PassageEditor({
  text,
  edited,
  onChange,
}: {
  text: string;
  edited: boolean;
  onChange: (text: string | null) => void;
}) {
  const field = useRef<HTMLTextAreaElement | null>(null);

  const mark = (marker: '==' | '__') => {
    const el = field.current;
    if (!el || el.selectionStart === el.selectionEnd) {
      useAppStore.getState().notify('Select a few words of the passage first.');
      return;
    }
    const { selectionStart: a, selectionEnd: b } = el;
    const picked = text.slice(a, b);
    const next =
      picked.startsWith(marker) && picked.endsWith(marker) && picked.length > 4
        ? picked.slice(2, -2)
        : `${marker}${picked}${marker}`;
    onChange(text.slice(0, a) + next + text.slice(b));
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a, a + next.length);
    });
  };

  const tool = 'inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4';
  return (
    <details>
      <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-semibold underline underline-offset-4">
        Trim or mark the passage
      </summary>
      <div className="flex flex-col gap-1 pb-2">
        <p className="text-[15px]">
          This changes the author’s words on your card. Write your own version further down.
        </p>
        <textarea
          ref={field}
          aria-label="The passage"
          value={text}
          rows={Math.max(3, Math.min(10, Math.ceil(text.length / 48)))}
          onChange={(e) => onChange(e.target.value)}
          className="w-full resize-y border-2 border-ink bg-white p-3 text-[17px] leading-normal text-pine"
        />
        <div className="flex flex-wrap gap-x-5">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => mark('==')} className={tool}>
            <Highlighter aria-hidden="true" className="h-4 w-4" /> Highlight
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => mark('__')} className={tool}>
            <Underline aria-hidden="true" className="h-4 w-4" /> Underline
          </button>
          {edited && (
            <button type="button" onClick={() => onChange(null)} className={tool}>
              Put the original back
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
