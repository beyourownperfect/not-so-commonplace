import { isStarterCard, OWN_BOOK } from '../lib/vault';
import { create } from 'zustand';
import { audioEngine } from '../audio/engine';
import { db, recordTombstone } from '../db/database';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Book,
  type Card,
  type CardKind,
  type CardStockColor,
  type QuietStats,
  type TabletopBoard,
  type Theme,
} from '../db/schema';
import { autoSync, type SyncState } from '../features/sync/autoSync';
import { withoutItems } from '../features/tabletop/boardItems';
import { computeFingerprint, pickCoverColor, slugify, uid } from '../lib/text';

export type NavTab = 'home' | 'desk' | 'themes' | 'library' | 'shuffle' | 'tabletop' | 'graph' | 'trash';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'calm' | 'joy' | 'warn';
}

export type ImportMode = 'file' | 'quick' | 'guide';

/** What a screen is showing besides its tab. Anything left out is cleared. */
export interface Place {
  theme?: string | null;
  book?: string | null;
  author?: string | null;
  board?: string | null;
}

const SETTINGS_KEY = 'commonplace_settings_v1';

function loadSettings(): AppSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      ambienceVolumes: {
        ...DEFAULT_SETTINGS.ambienceVolumes,
        ...(parsed.ambienceVolumes ?? {}),
      },
      githubSync: {
        ...DEFAULT_SETTINGS.githubSync,
        ...(parsed.githubSync ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: AppSettings): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function applyThemeClass(mode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
}

interface AppState {
  initialized: boolean;
  activeTab: NavTab;
  books: Book[];
  themes: Theme[];
  cards: Card[];
  boards: TabletopBoard[];
  stats: QuietStats;
  settings: AppSettings;
  toasts: ToastItem[];
  backtrackCardId: string | null;
  importModalOpen: boolean;
  importMode: ImportMode;
  settingsModalOpen: boolean;
  syncWizardOpen: boolean;
  printModalOpen: boolean;
  printSourceCards: Card[] | null;
  printTitle: string;
  readingBookId: string | null;
  readingChapterIndex: number | null;
  selectedThemeFilter: string | null;
  selectedAuthorFilter: string | null;
  selectedBookFilter: string | null;
  activeBoardId: string | null;

  syncState: SyncState;
  syncMessage: string | null;

  init: () => Promise<() => void>;
  refresh: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  go: (tab: NavTab, place?: Place) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateGitHubSync: (patch: Partial<AppSettings['githubSync']>) => void;
  notify: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  openBacktrack: (cardId: string | null) => void;
  setImportModalOpen: (open: boolean, mode?: ImportMode) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setSyncWizardOpen: (open: boolean) => void;
  openPrintModal: (opts: { cards: Card[]; title: string } | null) => void;
  openBookReader: (bookId: string | null, chapterIndex?: number) => void;
  setThemeFilter: (id: string | null) => void;
  setAuthorFilter: (author: string | null) => void;
  setBookFilter: (bookId: string | null) => void;
  setActiveBoardId: (id: string | null) => void;

  // Card/Theme/Book mutations
  addTheme: (name: string, stockColor?: CardStockColor) => Promise<Theme>;
  deleteTheme: (id: string) => Promise<{ themeName: string; untaggedCount: number }>;
  updateCard: (id: string, patch: Partial<Card>) => Promise<void>;
  /** Changes a card from what is stored now, so an edit cannot undo one that just synced in. */
  editCard: (id: string, change: (card: Card) => Partial<Card>) => Promise<void>;
  /** Files a card. `change` gets the card as stored at that moment and returns what to update. */
  keepCard: (id: string, change?: (card: Card) => Partial<Card>) => Promise<boolean>;
  toggleFavorite: (id: string) => Promise<void>;
  moveToTrash: (id: string) => Promise<void>;
  /** Moves the quotes that shipped with older versions of the app to Trash, once on each device. */
  removeStarterCards: () => Promise<boolean>;
  restoreFromTrash: (id: string) => Promise<void>;
  deletePermanently: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  createManualCard: (input: {
    bookTitle: string;
    author: string;
    text: string;
    reflection?: string;
    kind: CardKind;
    themes: string[];
    stockColor: CardStockColor;
    status?: 'inbox' | 'kept';
    page?: number;
    chapter?: string;
    chapterIndex?: number;
    paragraphIndex?: number;
    contextBefore?: string;
    contextAfter?: string;
    bookId?: string;
  }) => Promise<Card>;
  deleteBook: (bookId: string) => Promise<void>;
  toggleBookHidden: (bookId: string) => Promise<void>;

  // Tabletop Synthesis Board mutations
  createBoard: (title: string) => Promise<TabletopBoard>;
  updateBoard: (id: string, patch: Partial<TabletopBoard>) => Promise<void>;
  /** Changes a board from what is stored now, so two quick edits cannot undo each other. */
  editBoard: (
    id: string,
    change: (board: TabletopBoard) => Partial<TabletopBoard> | null,
  ) => Promise<void>;
  deleteBoard: (id: string) => Promise<void>;
  pinCardToBoard: (cardId: string, boardId?: string) => Promise<void>;
}

/** Names a chapter after what its first card is about. */
function chapterName(card: Card | undefined, themes: Theme[]): string {
  const about = themes.find((t) => card?.themes.includes(t.id))?.name ?? card?.bookTitle;
  return about ? `On ${about}`.slice(0, 120) : 'Chapter';
}

const SAMPLES_REMOVED_KEY = 'commonplace_samples_removed_v1';

/** Takes deleted cards off every board, keeping the notes written after them. Call it in a transaction. */
async function takeOffBoards(cardIds: string[]) {
  const gone = new Set(cardIds);
  const now = new Date().toISOString();
  for (const b of await db.boards.toArray()) {
    if (!b.items.some((i) => gone.has(i.cardId))) continue;
    await db.boards.update(b.id, { ...withoutItems(b, (i) => gone.has(i.cardId)), updatedAt: now });
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  activeTab: 'home',
  books: [],
  themes: [],
  cards: [],
  boards: [],
  stats: { id: 'stats', totalSorted: 0 },
  settings: loadSettings(),
  toasts: [],
  backtrackCardId: null,
  importModalOpen: false,
  importMode: 'file',
  settingsModalOpen: false,
  syncWizardOpen: false,
  printModalOpen: false,
  printSourceCards: null,
  printTitle: '',
  readingBookId: null,
  readingChapterIndex: null,
  selectedThemeFilter: null,
  selectedAuthorFilter: null,
  selectedBookFilter: null,
  activeBoardId: null,
  syncState: 'idle',
  syncMessage: null,

  init: async () => {
    const settings = get().settings;
    applyThemeClass(settings.themeMode);
    // Browser autoplay policy: start ambience off until user taps to resume
    const bootSettings: AppSettings = {
      ...settings,
      ambienceTrack: 'off',
      birdsEnabled: false,
    };
    audioEngine.configure({
      soundPack: bootSettings.soundPack,
      sfxVolume: bootSettings.sfxVolume,
      ambienceTrack: 'off',
      ambienceVolume: 0,
    });
    set({ settings: bootSettings });

    await get().refresh();

    // Handle Android PWA Web Share Target (?shared_text=...&shared_title=...)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sharedText = params.get('shared_text') || params.get('text') || '';
      const sharedTitle = params.get('shared_title') || params.get('title') || '';
      if (sharedText.trim()) {
        await get().createManualCard({
          text: sharedText.trim(),
          bookTitle: sharedTitle.trim() || 'Shared Quote',
          author: 'Clipped',
          kind: 'quote',
          themes: [],
          stockColor: 'cream',
          status: 'inbox',
        });
        get().notify('Saved. It is waiting at the Desk.', 'joy');
        window.history.replaceState({}, '', `${window.location.pathname}#/desk`);
      }
    }

    // Before the first sync starts, so the two never write at the same time
    const samplesMoved = await get().removeStarterCards();

    const cleanupSync = autoSync.init({
      getConfig: () => get().settings.githubSync,
      onStatus: (syncState, message, syncedAt) => {
        set({ syncState, syncMessage: message ?? null });
        if (syncedAt) {
          get().updateGitHubSync({ lastSyncedAt: syncedAt });
        }
      },
      onDataPulled: async () => {
        await get().refresh();
        get().notify('Your vault is up to date.', 'calm');
        await get().removeStarterCards();
      },
    });

    if (samplesMoved) autoSync.schedulePush();
    set({ initialized: true });
    return cleanupSync;
  },

  refresh: async () => {
    const [books, themes, cards, boards, stats] = await Promise.all([
      db.books.toArray(),
      db.themes.toArray(),
      db.cards.toArray(),
      db.boards.toArray(),
      db.meta.get('stats'),
    ]);
    books.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    themes.sort((a, b) => a.name.localeCompare(b.name));
    cards.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    boards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    set({
      books,
      themes,
      cards,
      boards,
      stats: stats ?? { id: 'stats', totalSorted: 0 },
    });
  },

  setActiveTab: (tab) => get().go(tab),

  go: (tab, place = {}) => {
    audioEngine.play('plop');
    set((s) => ({
      activeTab: tab,
      selectedThemeFilter: place.theme ?? null,
      selectedBookFilter: place.book ?? null,
      selectedAuthorFilter: place.author ?? null,
      activeBoardId: place.board ?? s.activeBoardId,
    }));
  },

  updateSettings: (patch) => {
    const prev = get().settings;
    const next: AppSettings = {
      ...prev,
      ...patch,
      ambienceVolumes: patch.ambienceVolumes ?? prev.ambienceVolumes,
    };
    saveSettings(next);
    if (patch.themeMode) applyThemeClass(next.themeMode);
    const activeVol =
      next.ambienceTrack === 'off' ? 0 : next.ambienceVolumes[next.ambienceTrack];
    audioEngine.configure({
      soundPack: next.soundPack,
      sfxVolume: next.sfxVolume,
      ambienceTrack: next.ambienceTrack,
      ambienceVolume: activeVol,
    });
    set({ settings: next });
  },

  updateGitHubSync: (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, githubSync: { ...cur.githubSync, ...patch } };
    saveSettings(next);
    set({ settings: next });
  },

  notify: (message, tone = 'calm') => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }));
    window.setTimeout(() => get().dismissToast(id), 3600);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  openBacktrack: (cardId) => {
    if (cardId) audioEngine.play('flip');
    set({ backtrackCardId: cardId });
  },

  setImportModalOpen: (open, mode = 'file') => {
    if (open) audioEngine.play('plop');
    set(open ? { importModalOpen: true, importMode: mode } : { importModalOpen: false });
  },

  setSettingsModalOpen: (open) => {
    if (open) audioEngine.play('plop');
    set({ settingsModalOpen: open });
  },

  setSyncWizardOpen: (open) => {
    if (open) audioEngine.play('plop');
    set({ syncWizardOpen: open });
  },

  openPrintModal: (opts) => {
    if (opts) {
      audioEngine.play('flip');
      set({ printModalOpen: true, printSourceCards: opts.cards, printTitle: opts.title });
    } else {
      set({ printModalOpen: false, printSourceCards: null, printTitle: '' });
    }
  },

  openBookReader: (bookId, chapterIndex) => {
    if (bookId) audioEngine.play('flip');
    set({ readingBookId: bookId, readingChapterIndex: chapterIndex ?? null });
  },

  setThemeFilter: (id) => set({ selectedThemeFilter: id }),
  setAuthorFilter: (author) => set({ selectedAuthorFilter: author }),
  setBookFilter: (bookId) => set({ selectedBookFilter: bookId }),
  setActiveBoardId: (id) => set({ activeBoardId: id }),

  addTheme: async (name, stockColor = 'cream') => {
    const trimmed = name.trim();
    const existing = get().themes.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const now = new Date().toISOString();
    const theme: Theme = {
      id: `theme_${slugify(trimmed) || uid('t')}`,
      name: trimmed,
      stockColor,
      createdAt: now,
      updatedAt: now,
    };
    await db.themes.put(theme);
    audioEngine.play('plop');
    await get().refresh();
    autoSync.schedulePush();
    return theme;
  },

  deleteTheme: async (id) => {
    const target = get().themes.find((t) => t.id === id);
    const themeName = target?.name ?? 'Theme';
    const now = new Date().toISOString();
    let untaggedCount = 0;

    await db.transaction('rw', [db.themes, db.cards, db.tombstones], async () => {
      await db.themes.delete(id);
      await recordTombstone('theme', id);
      const affected = await db.cards.where('themes').equals(id).toArray();
      untaggedCount = affected.length;
      for (const c of affected) {
        await db.cards.update(c.id, {
          themes: c.themes.filter((t) => t !== id),
          updatedAt: now,
        });
      }
    });
    if (get().selectedThemeFilter === id) set({ selectedThemeFilter: null });
    audioEngine.play('trash');
    get().notify(
      untaggedCount > 0
        ? `Deleted "${themeName}" and untagged ${untaggedCount} card${untaggedCount === 1 ? '' : 's'} (quotes kept safe).`
        : `Deleted "${themeName}".`,
    );
    await get().refresh();
    autoSync.schedulePush();
    return { themeName, untaggedCount };
  },

  updateCard: async (id, patch) => {
    await db.cards.update(id, { ...patch, updatedAt: new Date().toISOString() });
    await get().refresh();
    autoSync.schedulePush();
  },

  editCard: async (id, change) => {
    await db.transaction('rw', db.cards, async () => {
      const card = await db.cards.get(id);
      if (card) await db.cards.update(id, { ...change(card), updatedAt: new Date().toISOString() });
    });
    await get().refresh();
    autoSync.schedulePush();
  },

  keepCard: async (id, change) => {
    const now = new Date().toISOString();
    const nextTotal = get().stats.totalSorted + 1;
    const milestone = nextTotal > 0 && nextTotal % 5 === 0;

    await db.transaction('rw', [db.cards, db.meta], async () => {
      const card = await db.cards.get(id);
      await db.cards.update(id, {
        ...(card && change ? change(card) : {}),
        status: 'kept',
        incubatedAt: now,
        updatedAt: now,
      });
      await db.meta.put({ id: 'stats', totalSorted: nextTotal });
    });

    if (milestone) {
      audioEngine.play('oink');
      window.setTimeout(() => audioEngine.play('chink'), 260);
    } else {
      audioEngine.play('keep');
    }

    await get().refresh();
    autoSync.schedulePush();
    return milestone;
  },

  toggleFavorite: async (id) => {
    const card = get().cards.find((c) => c.id === id);
    if (!card) return;
    const next = !card.favorite;
    await db.cards.update(id, { favorite: next, updatedAt: new Date().toISOString() });
    audioEngine.play(next ? 'favorite' : 'plop');
    await get().refresh();
    autoSync.schedulePush();
  },

  moveToTrash: async (id) => {
    const now = new Date().toISOString();
    await db.cards.update(id, { status: 'trash', deletedAt: now, updatedAt: now });
    audioEngine.play('trash');
    get().notify('Let go. You can get it back from Trash.');
    await get().refresh();
    autoSync.schedulePush();
  },

  removeStarterCards: async () => {
    // Once only, so a sample the reader brings back from Trash stays
    if (localStorage.getItem(SAMPLES_REMOVED_KEY)) return false;
    const now = new Date().toISOString();
    let moved = 0;
    await db.transaction('rw', db.cards, async () => {
      const samples = (await db.cards.toArray()).filter((c) => isStarterCard(c) && c.status !== 'trash');
      for (const c of samples) {
        await db.cards.update(c.id, { status: 'trash', deletedAt: now, updatedAt: now });
      }
      moved = samples.length;
    });
    // None here yet may mean the vault is still on its way, so look again after the next sync
    if (moved === 0) return false;
    localStorage.setItem(SAMPLES_REMOVED_KEY, 'yes');
    get().notify(`Moved ${moved} sample quote${moved === 1 ? '' : 's'} to Trash.`);
    await get().refresh();
    autoSync.schedulePush();
    return true;
  },

  restoreFromTrash: async (id) => {
    const card = get().cards.find((c) => c.id === id);
    // A quote let go before it was ever filed goes back to the Desk, not onto a cover
    const wasFiled = Boolean(card && (card.incubatedAt || card.themes.length > 0));
    await db.cards.update(id, {
      status: wasFiled ? 'kept' : 'inbox',
      deletedAt: undefined,
      updatedAt: new Date().toISOString(),
    });
    audioEngine.play('chink');
    get().notify(wasFiled ? 'Restored with your filed quotes.' : 'Back at the Desk.', 'joy');
    await get().refresh();
    autoSync.schedulePush();
  },

  deletePermanently: async (id) => {
    await db.transaction('rw', [db.cards, db.tombstones, db.boards], async () => {
      await db.cards.delete(id);
      await recordTombstone('card', id);
      await takeOffBoards([id]);
    });
    audioEngine.play('trash');
    await get().refresh();
    autoSync.schedulePush();
  },

  emptyTrash: async () => {
    const trashIds = get().cards.filter((c) => c.status === 'trash').map((c) => c.id);
    await db.transaction('rw', [db.cards, db.tombstones, db.boards], async () => {
      await db.cards.bulkDelete(trashIds);
      await recordTombstone('card', trashIds);
      await takeOffBoards(trashIds);
    });
    audioEngine.play('trash');
    get().notify(`Deleted ${trashIds.length} quote${trashIds.length === 1 ? '' : 's'} for good.`);
    await get().refresh();
    autoSync.schedulePush();
  },

  createManualCard: async (input) => {
    const now = new Date().toISOString();
    const bookTitle = input.bookTitle.trim() || OWN_BOOK.bookTitle;
    const author = input.author.trim() || OWN_BOOK.author;

    let book = input.bookId ? get().books.find((b) => b.id === input.bookId) : undefined;
    if (!book) {
      book = get().books.find(
        (b) =>
          b.title.toLowerCase() === bookTitle.toLowerCase() &&
          b.author.toLowerCase() === author.toLowerCase(),
      );
    }

    if (!book) {
      book = {
        id: uid('book'),
        title: bookTitle,
        author,
        format: 'manual',
        hasLocalFile: false,
        coverColor: pickCoverColor(bookTitle),
        addedAt: now,
        updatedAt: now,
      };
      await db.books.put(book);
    }

    const fingerprint = await computeFingerprint(book.title, input.text);
    const card: Card = {
      id: uid('card'),
      bookId: book.id,
      bookTitle: book.title,
      author: book.author,
      text: input.text.trim(),
      kind: input.kind,
      themes: input.themes,
      reflection: input.reflection?.trim() ?? '',
      favorite: false,
      status: input.status ?? 'kept',
      stockColor: input.stockColor,
      locator: {
        type: input.chapterIndex !== undefined ? 'epub' : 'manual',
        page: input.page,
        chapter: input.chapter,
        chapterIndex: input.chapterIndex,
        paragraphIndex: input.paragraphIndex,
        contextBefore: input.contextBefore,
        contextAfter: input.contextAfter,
      },
      fingerprint,
      createdAt: now,
      updatedAt: now,
    };

    await db.cards.put(card);
    audioEngine.play('keep');
    await get().refresh();
    autoSync.schedulePush();
    return card;
  },

  deleteBook: async (bookId) => {
    await db.transaction('rw', [db.books, db.cards, db.bookFiles, db.tombstones, db.boards], async () => {
      const bookCards = await db.cards.where('bookId').equals(bookId).toArray();
      const cardIds = bookCards.map((c) => c.id);
      await db.books.delete(bookId);
      await db.bookFiles.delete(bookId);
      await db.cards.bulkDelete(cardIds);
      await recordTombstone('book', bookId);
      await recordTombstone('card', cardIds);
      await takeOffBoards(cardIds);
    });
    if (get().selectedBookFilter === bookId) set({ selectedBookFilter: null });
    audioEngine.play('trash');
    get().notify('Removed the book and its quotes.');
    await get().refresh();
    autoSync.schedulePush();
  },

  toggleBookHidden: async (bookId) => {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;
    const nextHidden = !book.hidden;
    await db.books.update(bookId, {
      hidden: nextHidden,
      updatedAt: new Date().toISOString(),
    });
    if (nextHidden && get().selectedBookFilter === bookId) {
      set({ selectedBookFilter: null });
    }
    audioEngine.play('plop');
    get().notify(
      nextHidden
        ? `Tucked "${book.title}" out of view — bring it back anytime from Books.`
        : `Brought "${book.title}" back into view.`,
    );
    await get().refresh();
    autoSync.schedulePush();
  },

  // Tabletop Synthesis Board mutations
  createBoard: async (title) => {
    const now = new Date().toISOString();
    const board: TabletopBoard = {
      id: uid('board'),
      title: title.trim() || 'Chapter',
      intro: '',
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.boards.put(board);
    audioEngine.play('plop');
    await get().refresh();
    set({ activeBoardId: board.id });
    autoSync.schedulePush();
    return board;
  },

  updateBoard: async (id, patch) => {
    await db.boards.update(id, { ...patch, updatedAt: new Date().toISOString() });
    await get().refresh();
    autoSync.schedulePush();
  },

  editBoard: async (id, change) => {
    let changed = false;
    await db.transaction('rw', db.boards, async () => {
      const board = await db.boards.get(id);
      const patch = board ? change(board) : null;
      if (!patch) return;
      await db.boards.update(id, { ...patch, updatedAt: new Date().toISOString() });
      changed = true;
    });
    if (!changed) return;
    await get().refresh();
    autoSync.schedulePush();
  },

  deleteBoard: async (id) => {
    await db.transaction('rw', [db.boards, db.tombstones], async () => {
      await db.boards.delete(id);
      await recordTombstone('board', id);
    });
    if (get().activeBoardId === id) set({ activeBoardId: null });
    audioEngine.play('trash');
    await get().refresh();
    autoSync.schedulePush();
  },

  pinCardToBoard: async (cardId, boardId) => {
    let target = boardId
      ? get().boards.find((b) => b.id === boardId)
      : get().boards.find((b) => b.id === get().activeBoardId) ?? get().boards[0];

    if (!target) {
      target = await get().createBoard(chapterName(get().cards.find((c) => c.id === cardId), get().themes));
    }

    if (target.items.some((i) => i.cardId === cardId)) {
      get().notify(`Already on “${target.title}”.`);
      return;
    }

    const nextItems = [
      ...target.items,
      { id: uid('bi'), cardId, bridgeNote: '', order: target.items.length },
    ];
    await get().updateBoard(target.id, { items: nextItems });
    audioEngine.play('chink');
    get().notify(`Put on “${target.title}”.`, 'joy');
  },
}));
