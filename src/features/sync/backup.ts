import JSZip from 'jszip';
import { db } from '../../db/database';
import {
  SCHEMA_VERSION,
  VaultExportSchema,
  type Book,
  type Card,
  type GitHubSyncConfig,
  type QuietStats,
  type Theme,
  type VaultExport,
} from '../../db/schema';
import { slugify } from '../../lib/text';

export async function buildVaultExport(): Promise<VaultExport> {
  const [books, themes, cards, stats] = await Promise.all([
    db.books.toArray(),
    db.themes.toArray(),
    db.cards.toArray(),
    db.meta.get('stats'),
  ]);

  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    books,
    themes,
    cards,
    stats,
  };
}

export async function downloadJsonBackup(): Promise<void> {
  const payload = await buildVaultExport();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `not-so-commonplace-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

export async function downloadMarkdownVaultZip(): Promise<void> {
  const payload = await buildVaultExport();
  const zip = new JSZip();
  const themeMap = new Map(payload.themes.map((t) => [t.id, t.name]));

  zip.file('library.json', JSON.stringify(payload, null, 2));

  // Create human-readable Markdown notes per book
  const kept = payload.cards.filter((c) => c.status === 'kept');
  const byBook = new Map<string, Card[]>();
  for (const card of kept) {
    const arr = byBook.get(card.bookId) ?? [];
    arr.push(card);
    byBook.set(card.bookId, arr);
  }

  let readme = `# Not So Commonplace Vault\n\nExported: ${payload.exportedAt}\n\n- **Books**: ${payload.books.length}\n- **Kept Cards**: ${kept.length}\n- **Themes**: ${payload.themes.length}\n\n## Books\n`;

  for (const book of payload.books) {
    const cards = byBook.get(book.id) ?? [];
    const fileName = `${slugify(book.title) || 'book'}.md`;
    readme += `- [${book.title}](books/${fileName}) by ${book.author} (${cards.length} cards)\n`;

    let md = `---\ntitle: "${book.title.replace(/"/g, '\\"')}"\nauthor: "${book.author.replace(/"/g, '\\"')}"\nformat: ${book.format}\n---\n\n# ${book.title}\n*by ${book.author}*\n\n`;
    for (const c of cards) {
      const tags = c.themes.map((id) => `#${slugify(themeMap.get(id) ?? id)}`).join(' ');
      const loc = c.locator.page ? `p. ${c.locator.page}` : c.locator.chapter ?? '';
      md += `> ${c.text}\n\n`;
      if (c.reflection) md += `**Note:** ${c.reflection}\n\n`;
      md += `*${c.kind.toUpperCase()}* ${loc ? `· ${loc}` : ''} ${c.favorite ? '· ★ Favorite' : ''} ${tags ? `· ${tags}` : ''}\n\n---\n\n`;
    }
    zip.file(`books/${fileName}`, md);
  }

  zip.file('README.md', readme);
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `not-so-commonplace-vault-${new Date().toISOString().slice(0, 10)}.zip`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Conflict-safe timestamp merge: keeps the most recently updated version of every book/theme/card.
 */
export function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(
  localItems: T[],
  remoteItems: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of localItems) map.set(item.id, item);
  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (!existing || new Date(remote.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      map.set(remote.id, remote);
    }
  }
  return Array.from(map.values());
}

export async function importVaultJson(rawText: string): Promise<{ books: number; cards: number; themes: number }> {
  const parsed = VaultExportSchema.parse(JSON.parse(rawText));

  const [localBooks, localThemes, localCards, localFileKeys] = await Promise.all([
    db.books.toArray(),
    db.themes.toArray(),
    db.cards.toArray(),
    db.bookFiles.toCollection().primaryKeys(),
  ]);

  const localFileSet = new Set(localFileKeys);
  const books: Book[] = mergeByUpdatedAt(localBooks, parsed.books).map((b) => ({
    ...b,
    // Never falsely claim a binary PDF/EPUB exists on a new device where only JSON was restored
    hasLocalFile: localFileSet.has(b.id),
  }));
  const themes: Theme[] = mergeByUpdatedAt(localThemes, parsed.themes);
  const cards: Card[] = mergeByUpdatedAt(localCards, parsed.cards);

  await db.transaction('rw', [db.books, db.themes, db.cards, db.meta], async () => {
    await db.books.bulkPut(books);
    await db.themes.bulkPut(themes);
    await db.cards.bulkPut(cards);
    if (parsed.stats) {
      const current = await db.meta.get('stats');
      const next: QuietStats = {
        id: 'stats',
        totalSorted: Math.max(current?.totalSorted ?? 0, parsed.stats.totalSorted),
      };
      await db.meta.put(next);
    }
  });

  return { books: parsed.books.length, cards: parsed.cards.length, themes: parsed.themes.length };
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const binary = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Sync structured library JSON to a user-owned private GitHub repository via GitHub REST API.
 * Every sync creates a durable Git commit — versioned forever and completely private.
 */
export async function syncWithGitHub(config: GitHubSyncConfig): Promise<{ syncedAt: string; message: string }> {
  if (!config.owner.trim() || !config.repo.trim() || !config.token.trim()) {
    throw new Error('Please enter your GitHub username, private repo name, and fine-grained token.');
  }

  const folder = config.folder.replace(/^\/+|\/+$/g, '') || 'vault';
  const filePath = `${folder}/library.json`;
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${filePath}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let remoteSha: string | undefined;
  let mergedRemoteCount = 0;

  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(config.branch || 'main')}`, { headers });
  if (getRes.ok) {
    const fileData = (await getRes.json()) as { sha: string; content: string };
    remoteSha = fileData.sha;
    const remoteJson = fromBase64Utf8(fileData.content);
    const imported = await importVaultJson(remoteJson);
    mergedRemoteCount = imported.cards;
  } else if (getRes.status !== 404) {
    const errText = await getRes.text();
    throw new Error(`GitHub read failed (${getRes.status}): ${errText.slice(0, 140)}`);
  }

  const freshPayload = await buildVaultExport();
  const body = {
    message: `sync(not-so-commonplace): ${freshPayload.cards.filter((c) => c.status === 'kept').length} cards (${new Date().toISOString().slice(0, 16)})`,
    content: toBase64Utf8(JSON.stringify(freshPayload, null, 2)),
    branch: config.branch || 'main',
    ...(remoteSha ? { sha: remoteSha } : {}),
  };

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`GitHub save failed (${putRes.status}): ${errText.slice(0, 140)}`);
  }

  return {
    syncedAt: freshPayload.exportedAt,
    message: remoteSha
      ? `Merged ${mergedRemoteCount} remote cards & committed to ${config.owner}/${config.repo}.`
      : `Created initial vault snapshot in ${config.owner}/${config.repo}.`,
  };
}
