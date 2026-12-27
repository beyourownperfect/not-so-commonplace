import { useState, type ReactNode } from 'react';
import { themeArt } from '../../art/covers';
import { HERO_SCENE } from '../../art/drawings';
import { Cover } from '../../components/Cover';
import { FormattedQuote } from '../../components/FormattedQuote';
import {
  count,
  quoteOfTheDay,
  readProgress,
  shelfBooks,
  sourceLine,
  themesByCount,
  visibleCards,
} from '../../lib/vault';
import { useAppStore, type NavTab } from '../../store/useAppStore';

const INTRO_KEY = 'commonplace_intro_v1';
const BATCH = 10;

function introDismissed(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

function Scene({ children }: { children: ReactNode }) {
  return (
    <section className="on-color relative overflow-hidden bg-dawn">
      <svg
        aria-hidden="true"
        viewBox="0 0 1280 380"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-0 left-0 h-[220px] w-full sm:h-[max(380px,29.7vw)]"
        dangerouslySetInnerHTML={{ __html: HERO_SCENE }}
      />
      <div className="wrap relative">
        <div className="flex max-w-[690px] flex-col gap-[18px] pb-[200px] pt-6 sm:pb-[218px] sm:pt-8">
          {children}
        </div>
      </div>
    </section>
  );
}

const heroTitle = 'font-hand text-[33px] leading-[1.14] sm:text-[clamp(38px,4.1vw,52px)]';

function Purpose() {
  return (
    <>
      <h1 className={heroTitle}>Turn the lines you love into chapters of your own.</h1>
      <p className="max-w-[600px] text-[18px] leading-normal sm:text-[20px]">
        This is your commonplace book, kept the way Robert Greene and Ryan Holiday keep theirs.
        Collect the best quotes from what you read, say them your way, connect them, and build a
        chapter from them.
      </p>
    </>
  );
}

interface Step {
  name: string;
  what: string;
  foot: ReactNode;
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <section className="bg-teal text-white">
      <ol
        aria-label="How it works"
        className="wrap grid gap-x-9 gap-y-6 pb-7 pt-8 sm:grid-cols-2 lg:grid-cols-4"
      >
        {steps.map((s, i) => (
          <li key={s.name} className="flex flex-col gap-1.5">
            <span className="flex items-baseline gap-3 font-hand">
              <span className="text-[32px] leading-none text-sun">{i + 1}</span>
              <span className="text-[23px] leading-tight">{s.name}</span>
            </span>
            <span className="text-base">{s.what}</span>
            <span className="mt-auto text-base font-semibold text-sun">{s.foot}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const WHAT = {
  collect: 'Bring in the lines you marked in a book.',
  say: 'Decide what you like about each one and rewrite it in your own words.',
  connect: 'File it under themes, so ideas from different books meet.',
  write: 'Lay related cards side by side and join them into one piece.',
};

function FirstVisit() {
  const openImport = useAppStore((s) => s.setImportModalOpen);
  const openSync = useAppStore((s) => s.setSyncWizardOpen);
  const ways = [
    {
      name: 'In a PDF',
      how: 'Every highlight comes in with its page number.',
      label: 'Choose a PDF',
      go: () => openImport(true, 'file'),
    },
    {
      name: 'On a Kindle',
      how: 'Use the My Clippings file from the device, or a notebook exported from the app.',
      label: 'Choose the file',
      go: () => openImport(true, 'file'),
    },
    {
      name: 'In a paper book',
      how: 'Type the line, the book and the page.',
      label: 'Type a quote',
      go: () => openImport(true, 'quick'),
    },
  ];
  return (
    <>
      <Scene>
        <Purpose />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <button type="button" onClick={() => openImport(true)} className="btn-red">
            Add your first book
          </button>
          <button type="button" onClick={() => openSync(true)} className="btn-text">
            I already have a vault
          </button>
        </div>
      </Scene>
      <Steps
        steps={[
          { name: 'Collect', what: WHAT.collect, foot: 'About a minute' },
          { name: 'Say it your way', what: WHAT.say, foot: 'A few at a time' },
          { name: 'Connect', what: WHAT.connect, foot: 'One tap for each theme' },
          { name: 'Write the chapter', what: WHAT.write, foot: 'Book and page included' },
        ]}
      />
      <section className="wrap flex flex-col gap-6 pb-14 pt-12">
        <h2 className="title-lg">Where are your highlights now?</h2>
        <div className="grid gap-x-11 gap-y-8 md:grid-cols-3">
          {ways.map((w) => (
            <div key={w.name} className="flex flex-col items-start gap-2">
              <h3 className="font-hand text-[23px]">{w.name}</h3>
              <p className="text-[17px] leading-normal">{w.how}</p>
              <button type="button" onClick={w.go} className="btn-line mt-auto">
                {w.label}
              </button>
            </div>
          ))}
        </div>
        <p className="max-w-[640px] text-[17px] leading-normal">
          Everything stays in this browser unless you turn on backup. Clearing your browser data
          deletes it, so export a copy or turn on backup.
        </p>
      </section>
    </>
  );
}

export function HomeView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const go = useAppStore((s) => s.go);
  const syncState = useAppStore((s) => s.syncState);
  const [intro, setIntro] = useState(() => !introDismissed());
  const [picked, setPicked] = useState<string | null>(null);

  const progress = readProgress(cards, books, themes);
  const visible = visibleCards(cards, books);
  const filed = visible.filter((c) => c.status === 'kept');

  // A device that is still fetching its vault is not a first visit
  if (visible.length === 0 && syncState === 'syncing') {
    return <p className="wrap py-24 font-hand text-[26px]">Opening your vault…</p>;
  }
  if (progress.empty && filed.length === 0) return <FirstVisit />;

  const ranked = themesByCount(themes, filed);
  const usable = ranked.filter((t) => t.count > 0);
  const current = usable.find((t) => t.theme.id === picked) ?? usable[0];
  const ofTheme = current ? filed.filter((c) => c.themes.includes(current.theme.id)) : [];
  const quote = quoteOfTheDay(progress.filed.length > 0 ? progress.filed : filed);
  const quoteTheme = quote ? themes.find((t) => quote.themes.includes(t.id)) : undefined;
  const waiting = visible.filter((c) => c.status === 'inbox').length;
  const batch = Math.min(BATCH, waiting);

  const toggleIntro = (show: boolean) => {
    setIntro(show);
    try {
      if (show) localStorage.removeItem(INTRO_KEY);
      else localStorage.setItem(INTRO_KEY, 'dismissed');
    } catch {
      // Private browsing: the introduction simply returns next time
    }
  };

  const main =
    waiting > 0 ? (
      <button type="button" onClick={() => go('desk')} className="btn-red">
        {batch === 1 ? 'Sort the last quote' : `Sort your next ${batch} quotes`}
      </button>
    ) : (
      <button type="button" onClick={() => go('shuffle')} className="btn-red">
        See a quote again
      </button>
    );

  const link = (tab: NavTab, label: string) => (
    <button type="button" onClick={() => go(tab)} className="btn-text text-left">
      {label}
    </button>
  );

  return (
    <>
      <Scene>
        {intro || !quote ? (
          <>
            <Purpose />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {main}
              {quote && (
                <button type="button" onClick={() => toggleIntro(false)} className="btn-text">
                  I know this, show me a quote
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <h1
              className={
                quote.text.length < 130 ? heroTitle : 'font-hand text-[23px] leading-[1.3] sm:text-[28px]'
              }
            >
              <FormattedQuote text={quote.text} />
            </h1>
            <p className="text-[18px]">
              {sourceLine(quote)}
              {quoteTheme && `. From your ${quoteTheme.name} cover`}.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {main}
              {quoteTheme && (
                <button
                  type="button"
                  onClick={() => go('themes', { theme: quoteTheme.id })}
                  className="btn-text"
                >
                  Open the cover
                </button>
              )}
              <button type="button" onClick={() => toggleIntro(true)} className="btn-text">
                What is this site for?
              </button>
            </div>
          </>
        )}
      </Scene>

      <Steps
        steps={[
          {
            name: 'Collect',
            what: WHAT.collect,
            foot: link(
              'library',
              `${count(visible.length, 'quote')} from ${count(shelfBooks(books, cards).filter((b) => !b.hidden).length, 'book')}`,
            ),
          },
          { name: 'Say it your way', what: WHAT.say, foot: link('desk', 'Sort at the Desk') },
          { name: 'Connect', what: WHAT.connect, foot: link('graph', 'See the graph') },
          { name: 'Write the chapter', what: WHAT.write, foot: link('tabletop', 'Open the Tabletop') },
        ]}
      />

      {current && (
        <section className="wrap flex flex-col gap-6 pb-14 pt-12">
          <div className="flex flex-col gap-2.5">
            <h2 className="title-lg">What could you write about today?</h2>
            <p className="max-w-[640px] text-[18px] leading-normal">
              Highlights get forgotten inside the book where you made them. Pick a theme and see
              what you have already collected on it.
            </p>
          </div>
          <div role="group" aria-label="Themes" className="flex flex-wrap gap-2">
            {usable.map(({ theme }) => {
              const on = theme.id === current.theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(theme.id)}
                  className={`min-h-[44px] rounded-full border-2 border-ink px-4 text-base font-semibold ${
                    on ? 'bg-ink text-paper' : ''
                  }`}
                >
                  {theme.name}
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="flex flex-col gap-8 sm:flex-row sm:gap-12">
            <div className="flex w-full max-w-[250px] shrink-0 flex-col gap-4">
              <Cover art={themeArt(current.theme.name)} title={current.theme.name} />
              <button
                type="button"
                onClick={() => go('themes', { theme: current.theme.id })}
                className="btn-dark"
              >
                Open the cover
              </button>
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <p className="text-[18px] font-bold">
                You have {count(ofTheme.length, 'quote')} on {current.theme.name}, from{' '}
                {count(new Set(ofTheme.map((c) => c.bookId)).size, 'book')}.
              </p>
              {ofTheme.slice(0, 3).map((c) => (
                <div key={c.id} className="flex flex-col gap-1.5">
                  <p className="line-clamp-5 font-hand text-[21px] leading-[1.42]">
                    <FormattedQuote text={c.text} />
                  </p>
                  <p className="text-base">{sourceLine(c)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="border-t-2 border-ink">
        <div className="wrap flex flex-col gap-5 pb-14 pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-7">
            <h2 className="title-lg">Your covers</h2>
            {link('graph', 'See everything as a graph')}
          </div>
          <CoverGrid />
        </div>
      </section>
    </>
  );
}

/** Every theme as a cover, fullest first. Shared by Home and Covers. */
export function CoverGrid() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const go = useAppStore((s) => s.go);
  const visible = visibleCards(cards, books);
  const ranked = themesByCount(themes, visible.filter((c) => c.status === 'kept'));
  const loose = visible.filter((c) => c.status === 'inbox').length;
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-5">
      {ranked.map(({ theme, count: n }) => (
        <button
          key={theme.id}
          type="button"
          onClick={() => go('themes', { theme: theme.id })}
          className="block text-left transition-transform hover:-translate-y-1"
        >
          <Cover art={themeArt(theme.name)} title={theme.name} note={count(n, 'quote')} />
        </button>
      ))}
      {loose > 0 && (
        <button
          type="button"
          onClick={() => go('desk')}
          className="flex aspect-[3/4] flex-col justify-between border-2 border-ink p-3 text-left"
        >
          <span className="font-hand text-[21px] leading-tight">
            {count(loose, 'quote has', 'quotes have')} no cover yet
          </span>
          <span className="text-base font-semibold underline underline-offset-4">Sort a few</span>
        </button>
      )}
    </div>
  );
}
