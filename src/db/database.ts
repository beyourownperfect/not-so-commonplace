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

export async function recordTombstone(
  kind: Tombstone['kind'],
  ids: string | string[],
): Promise<void> {
  const list = Array.isArray(ids) ? ids : [ids];
  if (list.length === 0) return;
  const deletedAt = new Date().toISOString();
  await db.tombstones.bulkPut(list.map((id) => ({ id, kind, deletedAt })));
}
