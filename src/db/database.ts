import Dexie, { type Table } from 'dexie';
import type { Book, Card, QuietStats, TabletopBoard, Theme, Tombstone } from './schema';

export interface LocalBookFile {
  bookId: string;
  mimeType: string;
  fileName: string;
  blob: Blob;
  size: number;
  storedAt: string;
}

class CommonplaceDB extends Dexie {
  books!: Table<Book, string>;
  themes!: Table<Theme, string>;
  cards!: Table<Card, string>;
  boards!: Table<TabletopBoard, string>;
  tombstones!: Table<Tombstone, string>;
  bookFiles!: Table<LocalBookFile, string>;
  meta!: Table<QuietStats, string>;

  constructor() {
    super('commonplace_second_brain');
    this.version(1).stores({
      books: 'id, title, author, format, addedAt',
      themes: 'id, name, stockColor',
      cards: 'id, bookId, author, kind, status, favorite, fingerprint, createdAt, *themes',
      bookFiles: 'bookId, fileName',
      meta: 'id',
    });
    // Phase 2A/2D migration: adds Tabletop boards & deletion tombstones without touching existing data
    this.version(2).stores({
      books: 'id, title, author, format, addedAt',
      themes: 'id, name, stockColor',
      cards: 'id, bookId, author, kind, status, favorite, fingerprint, createdAt, *themes',
      boards: 'id, title, updatedAt',
      tombstones: 'id, kind, deletedAt',
      bookFiles: 'bookId, fileName',
      meta: 'id',
    });
  }
}

export const db = new CommonplaceDB();

const SEED_FLAG_KEY = 'commonplace_seeded_v1';

export async function recordTombstone(
  kind: Tombstone['kind'],
  ids: string | string[],
): Promise<void> {
  const list = Array.isArray(ids) ? ids : [ids];
  if (list.length === 0) return;
  const deletedAt = new Date().toISOString();
  await db.tombstones.bulkPut(list.map((id) => ({ id, kind, deletedAt })));
}

export async function seedIfEmpty(): Promise<void> {
  const count = await db.cards.count();
  const alreadySeeded =
    typeof localStorage !== 'undefined' && localStorage.getItem(SEED_FLAG_KEY) === 'true';

  if (count > 0 || alreadySeeded) return;

  const now = new Date().toISOString();
  const eightDaysAgo = new Date(Date.now() - 8 * 86400_000).toISOString();

  const starterThemes: Theme[] = [
    { id: 'theme_loneliness', name: 'Loneliness', stockColor: 'lavender', createdAt: now, updatedAt: now },
    { id: 'theme_wisdom', name: 'Wisdom', stockColor: 'cream', createdAt: now, updatedAt: now },
    { id: 'theme_courage', name: 'Courage', stockColor: 'amber', createdAt: now, updatedAt: now },
    { id: 'theme_happiness', name: 'Happiness', stockColor: 'sage', createdAt: now, updatedAt: now },
    { id: 'theme_life', name: 'Life', stockColor: 'sky', createdAt: now, updatedAt: now },
    { id: 'theme_death', name: 'Death', stockColor: 'rose', createdAt: now, updatedAt: now },
  ];

  const starterBooks: Book[] = [
    {
      id: 'book_meditations',
      title: 'Meditations',
      author: 'Marcus Aurelius',
      format: 'manual',
      hasLocalFile: false,
      coverColor: 'sky',
      addedAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'book_letters_stoic',
      title: 'Letters from a Stoic',
      author: 'Seneca',
      format: 'manual',
      hasLocalFile: false,
      coverColor: 'amber',
      addedAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'book_walden',
      title: 'Walden',
      author: 'Henry David Thoreau',
      format: 'manual',
      hasLocalFile: false,
      coverColor: 'sage',
      addedAt: eightDaysAgo,
      updatedAt: now,
    },
  ];

  const starterCards: Card[] = [
    {
      id: 'card_seed_1',
      bookId: 'book_meditations',
      bookTitle: 'Meditations',
      author: 'Marcus Aurelius',
      text: 'The happiness of your life depends upon the quality of your thoughts.',
      kind: 'quote',
      themes: ['theme_happiness', 'theme_wisdom'],
      reflection: 'Return to this on restless mornings. Change the room inside your head first.',
      favorite: true,
      status: 'kept',
      stockColor: 'sage',
      locator: {
        type: 'manual',
        page: 42,
        chapter: 'Book IV',
        contextBefore: 'Keep your attention on what is within your own mind.',
        contextAfter: 'Guard them accordingly, and take care that you entertain no notions unsuitable to virtue.',
      },
      fingerprint: 'seed_marcus_quality_thoughts',
      createdAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'card_seed_2',
      bookId: 'book_walden',
      bookTitle: 'Walden',
      author: 'Henry David Thoreau',
      text: 'I never found the companion that was so companionable as solitude.',
      kind: 'craft',
      themes: ['theme_loneliness', 'theme_happiness'],
      reflection: 'Notice the soft musical repeat of companion / companionable.',
      favorite: true,
      status: 'kept',
      stockColor: 'lavender',
      locator: {
        type: 'manual',
        page: 135,
        chapter: 'Solitude',
        contextBefore: 'I love to be alone.',
        contextAfter: 'We are for the most part more lonely when we go abroad among men than when we stay in our chambers.',
      },
      fingerprint: 'seed_thoreau_solitude',
      createdAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'card_seed_3',
      bookId: 'book_letters_stoic',
      bookTitle: 'Letters from a Stoic',
      author: 'Seneca',
      text: 'We suffer more often in imagination than in reality.',
      kind: 'quote',
      themes: ['theme_courage', 'theme_wisdom'],
      reflection: 'Good antidote when waiting for bad news that may never arrive.',
      favorite: false,
      status: 'kept',
      stockColor: 'amber',
      locator: {
        type: 'manual',
        page: 56,
        chapter: 'Letter XIII',
        contextBefore: 'There are more things likely to frighten us than there are to crush us.',
        contextAfter: 'I am not asking you to be fearless, only not to anticipate trouble.',
      },
      fingerprint: 'seed_seneca_imagination',
      createdAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'card_seed_4',
      bookId: 'book_letters_stoic',
      bookTitle: 'Letters from a Stoic',
      author: 'Seneca',
      text: 'Begin at once to live, and count each separate day as a separate life.',
      kind: 'quote',
      themes: ['theme_life', 'theme_death'],
      reflection: '',
      favorite: false,
      status: 'kept',
      stockColor: 'sky',
      locator: {
        type: 'manual',
        page: 194,
        chapter: 'Letter CI',
      },
      fingerprint: 'seed_seneca_separate_day',
      createdAt: eightDaysAgo,
      updatedAt: now,
    },
    {
      id: 'card_seed_inbox_1',
      bookId: 'book_meditations',
      bookTitle: 'Meditations',
      author: 'Marcus Aurelius',
      text: 'It is not death that a man should fear, but he should fear never beginning to live.',
      kind: 'quote',
      themes: ['theme_death'],
      reflection: '',
      favorite: false,
      status: 'inbox',
      stockColor: 'rose',
      locator: {
        type: 'manual',
        page: 118,
        chapter: 'Book XII',
      },
      fingerprint: 'seed_marcus_never_begin',
      createdAt: eightDaysAgo,
      updatedAt: now,
    },
  ];

  await db.transaction('rw', [db.themes, db.books, db.cards, db.meta], async () => {
    await db.themes.bulkPut(starterThemes);
    await db.books.bulkPut(starterBooks);
    await db.cards.bulkPut(starterCards);
    await db.meta.put({
      id: 'stats',
      totalSorted: 4,
    });
  });

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SEED_FLAG_KEY, 'true');
  }
}
