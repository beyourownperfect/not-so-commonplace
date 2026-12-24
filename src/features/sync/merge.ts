import {
  SCHEMA_VERSION,
  type QuietStats,
  type Tombstone,
  type TombstoneKind,
  type VaultExport,
} from '../../db/schema';

const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Remove expired tombstones (> 90 days old) to keep vault JSON lean forever.
 */
export function pruneTombstones(tombstones: Tombstone[], nowMs = Date.now()): Tombstone[] {
  const cutoff = nowMs - TOMBSTONE_TTL_MS;
  return tombstones.filter((t) => new Date(t.deletedAt).getTime() >= cutoff);
}

/**
 * Merge tombstone lists, keeping the newest deletedAt timestamp per (kind, id).
 */
export function mergeTombstones(
  local: Tombstone[],
  remote: Tombstone[],
  nowMs = Date.now(),
): Tombstone[] {
  const map = new Map<string, Tombstone>();
  for (const t of [...local, ...remote]) {
    const key = `${t.kind}:${t.id}`;
    const existing = map.get(key);
    if (!existing || new Date(t.deletedAt).getTime() > new Date(existing.deletedAt).getTime()) {
      map.set(key, t);
    }
  }
  return pruneTombstones(Array.from(map.values()), nowMs);
}

/**
 * Conflict-safe timestamp merge that respects deletion tombstones so permanently deleted
 * cards, themes, books, or boards never resurrect when pulling from another device.
 * If an item's updatedAt is strictly newer than its tombstone, the edit wins back.
 */
export function mergeCollectionWithTombstones<T extends { id: string; updatedAt: string }>(
  localItems: T[],
  remoteItems: T[],
  tombstones: Tombstone[],
  kind: TombstoneKind,
): T[] {
  const tombMap = new Map<string, number>();
  for (const t of tombstones) {
    if (t.kind !== kind) continue;
    tombMap.set(t.id, new Date(t.deletedAt).getTime());
  }

  const map = new Map<string, T>();
  for (const item of localItems) map.set(item.id, item);
  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (!existing || new Date(remote.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      map.set(remote.id, remote);
    }
  }

  const result: T[] = [];
  for (const item of map.values()) {
    const deletedMs = tombMap.get(item.id);
    if (deletedMs !== undefined && new Date(item.updatedAt).getTime() <= deletedMs) {
      continue;
    }
    result.push(item);
  }
  return result;
}

/**
 * Merge two complete VaultExport snapshots deterministically across devices.
 */
export function mergeVaults(
  local: VaultExport,
  remote: VaultExport,
  nowMs = Date.now(),
): VaultExport {
  const tombstones = mergeTombstones(local.tombstones ?? [], remote.tombstones ?? [], nowMs);

  const books = mergeCollectionWithTombstones(local.books, remote.books, tombstones, 'book');
  const themes = mergeCollectionWithTombstones(local.themes, remote.themes, tombstones, 'theme');
  const cards = mergeCollectionWithTombstones(local.cards, remote.cards, tombstones, 'card');
  const rawBoards = mergeCollectionWithTombstones(
    local.boards ?? [],
    remote.boards ?? [],
    tombstones,
    'board',
  );

  // Prune any dangling card references from Tabletop boards after permanent card deletions
  const validCardIds = new Set(cards.map((c) => c.id));
  const boards = rawBoards.map((board) => ({
    ...board,
    items: board.items
      .filter((item) => validCardIds.has(item.cardId))
      .map((item, idx) => ({ ...item, order: idx })),
  }));

  const stats: QuietStats = {
    id: 'stats',
    totalSorted: Math.max(local.stats?.totalSorted ?? 0, remote.stats?.totalSorted ?? 0),
  };

  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    books,
    themes,
    cards,
    boards,
    tombstones,
    stats,
  };
}
