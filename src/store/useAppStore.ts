import { create } from 'zustand';
import { audioEngine } from '../audio/engine';
import { db, seedIfEmpty } from '../db/database';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Book,
  type Card,
  type CardKind,
  type CardStockColor,
  type QuietStats,
  type Theme,
} from '../db/schema';
import { computeFingerprint, pickCoverColor, slugify, todayIsoDate, uid } from '../lib/text';

export type NavTab = 'desk' | 'themes' | 'library' | 'shuffle' | 'graph' | 'trash';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'calm' | 'joy' | 'warn';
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
  stats: QuietStats;
  settings: AppSettings;
  toasts: ToastItem[];
  backtrackCardId: string | null;
  importModalOpen: boolean;
  settingsModalOpen: boolean;
  readingBookId: string | null;
  selectedThemeFilter: string | null;
  selectedAuthorFilter: string | null;
  selectedBookFilter: string | null;

  init: () => Promise<void>;
  refresh: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateGitHubSync: (patch: Partial<AppSettings['githubSync']>) => void;
  notify: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  openBacktrack: (cardId: string | null) => void;
  setImportModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  openBookReader: (bookId: string | null) => void;
  setThemeFilter: (id: string | null) => void;
  setAuthorFilter: (author: string | null) => void;
  setBookFilter: (bookId: string | null) => void;

  // Mutations
  addTheme: (name: string, stockColor?: CardStockColor, description?: string) => Promise<Theme>;
  deleteTheme: (id: string) => Promise<{ themeName: string; untaggedCount: number }>;
  skipInboxCard: (id: string) => Promise<void>;
  updateCard: (id: string, patch: Partial<Card>) => Promise<void>;
  keepCard: (id: string, patch?: Partial<Card>) => Promise<boolean>; // returns true if milestone hit
  toggleFavorite: (id: string) => Promise<void>;
  moveToTrash: (id: string) => Promise<void>;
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
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  activeTab: 'desk',
  books: [],
  themes: [],
  cards: [],
  stats: { id: 'stats', totalSorted: 0, currentStreak: 0 },
  settings: loadSettings(),
  toasts: [],
  backtrackCardId: null,
  importModalOpen: false,
  settingsModalOpen: false,
  readingBookId: null,
  selectedThemeFilter: null,
  selectedAuthorFilter: null,
  selectedBookFilter: null,

  init: async () => {
    const settings = get().settings;
    applyThemeClass(settings.themeMode);
    audioEngine.configure({
      soundPack: settings.soundPack,
      sfxVolume: settings.sfxVolume,
      birdsVolume: settings.birdsVolume,
      birdsEnabled: false, // browser autoplay policy: wait for explicit user toggle
    });
    if (settings.birdsEnabled) {
      // keep saved visual preference softly off until clicked so audio never errors
      set({ settings: { ...settings, birdsEnabled: false } });
    }
    await seedIfEmpty();
    await get().refresh();
    set({ initialized: true });
  },

  refresh: async () => {
    const [books, themes, cards, stats] = await Promise.all([
      db.books.toArray(),
      db.themes.toArray(),
      db.cards.toArray(),
      db.meta.get('stats'),
    ]);
    books.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    themes.sort((a, b) => a.name.localeCompare(b.name));
    cards.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    set({
      books,
      themes,
      cards,
      stats: stats ?? { id: 'stats', totalSorted: 0, currentStreak: 0 },
    });
  },

  setActiveTab: (tab) => {
    audioEngine.play('plop');
    set({ activeTab: tab });
  },

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    saveSettings(next);
    if (patch.themeMode) applyThemeClass(next.themeMode);
    audioEngine.configure({
      soundPack: next.soundPack,
      sfxVolume: next.sfxVolume,
      birdsVolume: next.birdsVolume,
      birdsEnabled: next.birdsEnabled,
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

  setImportModalOpen: (open) => {
    if (open) audioEngine.play('plop');
    set({ importModalOpen: open });
  },

  setSettingsModalOpen: (open) => {
    if (open) audioEngine.play('plop');
    set({ settingsModalOpen: open });
  },

  openBookReader: (bookId) => {
    if (bookId) audioEngine.play('flip');
    set({ readingBookId: bookId });
  },

  setThemeFilter: (id) => set({ selectedThemeFilter: id }),
  setAuthorFilter: (author) => set({ selectedAuthorFilter: author }),
  setBookFilter: (bookId) => set({ selectedBookFilter: bookId }),

  addTheme: async (name, stockColor = 'cream', description = '') => {
    const trimmed = name.trim();
    const existing = get().themes.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const now = new Date().toISOString();
    const theme: Theme = {
      id: `theme_${slugify(trimmed) || uid('t')}`,
      name: trimmed,
      stockColor,
      description: description.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    await db.themes.put(theme);
    audioEngine.play('plop');
    await get().refresh();
    return theme;
  },

  deleteTheme: async (id) => {
    const target = get().themes.find((t) => t.id === id);
    const themeName = target?.name ?? 'Theme';
    const now = new Date().toISOString();
    let untaggedCount = 0;

    await db.transaction('rw', [db.themes, db.cards], async () => {
      await db.themes.delete(id);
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
    return { themeName, untaggedCount };
  },

  skipInboxCard: async (id) => {
    // Move card to the back of the inbox stack by bumping its createdAt older than the oldest inbox card
    const inbox = get().cards.filter((c) => c.status === 'inbox');
    if (inbox.length <= 1) return;
    const oldest = inbox[inbox.length - 1];
    const olderTs = new Date(new Date(oldest.createdAt).getTime() - 1000).toISOString();
    await db.cards.update(id, { createdAt: olderTs, updatedAt: new Date().toISOString() });
    audioEngine.play('flip');
    await get().refresh();
  },

  updateCard: async (id, patch) => {
    await db.cards.update(id, { ...patch, updatedAt: new Date().toISOString() });
    await get().refresh();
  },

  keepCard: async (id, patch = {}) => {
    const now = new Date().toISOString();
    const today = todayIsoDate();
    const prevStats = get().stats;

    let nextStreak = prevStats.currentStreak || 1;
    if (prevStats.lastActiveDate && prevStats.lastActiveDate !== today) {
      const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
      nextStreak = prevStats.lastActiveDate === yesterday ? prevStats.currentStreak + 1 : 1;
    }

    const nextTotal = prevStats.totalSorted + 1;
    const milestone = nextTotal > 0 && nextTotal % 5 === 0;

    await db.transaction('rw', [db.cards, db.meta], async () => {
      await db.cards.update(id, {
        ...patch,
        status: 'kept',
        incubatedAt: now,
        updatedAt: now,
      });
      await db.meta.put({
        id: 'stats',
        totalSorted: nextTotal,
        currentStreak: nextStreak,
        lastActiveDate: today,
      });
    });

    if (milestone) {
      audioEngine.play('oink');
      window.setTimeout(() => audioEngine.play('chink'), 260);
    } else {
      audioEngine.play('keep');
    }

    await get().refresh();
    return milestone;
  },

  toggleFavorite: async (id) => {
    const card = get().cards.find((c) => c.id === id);
    if (!card) return;
    const next = !card.favorite;
    await db.cards.update(id, { favorite: next, updatedAt: new Date().toISOString() });
    audioEngine.play(next ? 'favorite' : 'plop');
    await get().refresh();
  },

  moveToTrash: async (id) => {
    const now = new Date().toISOString();
    await db.cards.update(id, { status: 'trash', deletedAt: now, updatedAt: now });
    audioEngine.play('trash');
    get().notify('Moved to Trash Bin — recoverable anytime.');
    await get().refresh();
  },

  restoreFromTrash: async (id) => {
    await db.cards.update(id, {
      status: 'kept',
      deletedAt: undefined,
      updatedAt: new Date().toISOString(),
    });
    audioEngine.play('chink');
    get().notify('Restored back to your commonplace box.', 'joy');
    await get().refresh();
  },

  deletePermanently: async (id) => {
    await db.cards.delete(id);
    audioEngine.play('trash');
    await get().refresh();
  },

  emptyTrash: async () => {
    const trashIds = get().cards.filter((c) => c.status === 'trash').map((c) => c.id);
    await db.cards.bulkDelete(trashIds);
    audioEngine.play('trash');
    get().notify(`Cleared ${trashIds.length} discarded note${trashIds.length === 1 ? '' : 's'}.`);
    await get().refresh();
  },

  createManualCard: async (input) => {
    const now = new Date().toISOString();
    const bookTitle = input.bookTitle.trim() || 'Personal Notes';
    const author = input.author.trim() || 'Me';

    let book = input.bookId ? get().books.find((b) => b.id === input.bookId) : undefined;
    if (!book) {
      book = get().books.find(
        (b) => b.title.toLowerCase() === bookTitle.toLowerCase() && b.author.toLowerCase() === author.toLowerCase(),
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
    return card;
  },

  deleteBook: async (bookId) => {
    await db.transaction('rw', [db.books, db.cards, db.bookFiles], async () => {
      await db.books.delete(bookId);
      await db.bookFiles.delete(bookId);
      const bookCards = await db.cards.where('bookId').equals(bookId).toArray();
      await db.cards.bulkDelete(bookCards.map((c) => c.id));
    });
    if (get().selectedBookFilter === bookId) set({ selectedBookFilter: null });
    audioEngine.play('trash');
    get().notify('Removed book and its cards from local library.');
    await get().refresh();
  },
}));
