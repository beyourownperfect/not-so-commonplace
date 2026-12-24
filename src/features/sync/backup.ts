import JSZip from 'jszip';
import { db } from '../../db/database';
import {
  SCHEMA_VERSION,
  VaultExportSchema,
  type Card,
  type GitHubSyncConfig,
  type VaultExport,
} from '../../db/schema';
import { slugify } from '../../lib/text';
import { mergeVaults, pruneTombstones } from './merge';

export async function buildVaultExport(): Promise<VaultExport> {
  const [books, themes, cards, boards, tombstones, stats] = await Promise.all([
    db.books.toArray(),
    db.themes.toArray(),
    db.cards.toArray(),
    db.boards.toArray(),
    db.tombstones.toArray(),
    db.meta.get('stats'),
  ]);

  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    books,
    themes,
    cards,
    boards,
    tombstones: pruneTombstones(tombstones),
    stats,
  };
}

export async function applyMergedVault(merged: VaultExport): Promise<void> {
  const localFileKeys = await db.bookFiles.toCollection().primaryKeys();
  const localFileSet = new Set(localFileKeys);

  // Never falsely claim a binary PDF/EPUB exists on a device where only JSON was restored
  const safeBooks = merged.books.map((b) => ({
    ...b,
    hasLocalFile: localFileSet.has(b.id),
  }));

  await db.transaction(
    'rw',
    [db.books, db.themes, db.cards, db.boards, db.tombstones, db.meta],
    async () => {
      await db.books.clear();
      await db.themes.clear();
      await db.cards.clear();
      await db.boards.clear();
      await db.tombstones.clear();

      await db.books.bulkPut(safeBooks);
      await db.themes.bulkPut(merged.themes);
      await db.cards.bulkPut(merged.cards);
      await db.boards.bulkPut(merged.boards);
      await db.tombstones.bulkPut(merged.tombstones);
      if (merged.stats) {
        await db.meta.put(merged.stats);
      }
    },
  );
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

  const kept = payload.cards.filter((c) => c.status === 'kept');
  const byBook = new Map<string, Card[]>();
  for (const card of kept) {
    const arr = byBook.get(card.bookId) ?? [];
    arr.push(card);
    byBook.set(card.bookId, arr);
  }

  let readme = `# Not So Commonplace Vault\n\nExported: ${payload.exportedAt}\n\n- **Books**: ${payload.books.length}\n- **Kept Cards**: ${kept.length}\n- **Themes**: ${payload.themes.length}\n- **Tabletop Boards**: ${payload.boards.length}\n\n## Books\n`;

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

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importVaultJson(
  rawText: string,
): Promise<{ books: number; cards: number; themes: number; boards: number }> {
  const parsed = VaultExportSchema.parse(JSON.parse(rawText));
  const local = await buildVaultExport();
  const merged = mergeVaults(local, parsed);
  await applyMergedVault(merged);

  return {
    books: merged.books.length,
    cards: merged.cards.length,
    themes: merged.themes.length,
    boards: merged.boards.length,
  };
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
 * Handles tombstones, merges by updatedAt, and retries cleanly once on HTTP 409 conflict.
 */
export async function syncWithGitHub(
  config: GitHubSyncConfig,
  opts?: { pullOnly?: boolean; skipRetry?: boolean; fetchImpl?: typeof fetch },
): Promise<{ syncedAt: string; message: string; mergedChanged: boolean }> {
  const fetchFn = opts?.fetchImpl ?? fetch;

  if (!config.owner.trim() || !config.repo.trim() || !config.token.trim()) {
    throw new Error('Please enter your GitHub username, private repo name, and fine-grained token.');
  }

  const folder = config.folder.replace(/^\/+|\/+$/g, '') || 'vault';
  const filePath = `${folder}/library.json`;
  const branch = config.branch.trim() || 'main';
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(config.repo.trim())}/contents/${filePath}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let remoteSha: string | undefined;
  let remoteVault: VaultExport | null = null;

  const getRes = await fetchFn(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const fileData = (await getRes.json()) as { sha: string; content: string };
    remoteSha = fileData.sha;
    remoteVault = VaultExportSchema.parse(JSON.parse(fromBase64Utf8(fileData.content)));
  } else if (getRes.status !== 404) {
    const errText = await getRes.text();
    throw new Error(`GitHub read failed (${getRes.status}): ${errText.slice(0, 140)}`);
  }

  const localVault = await buildVaultExport();
  const merged = remoteVault ? mergeVaults(localVault, remoteVault) : localVault;

  const localSig = JSON.stringify({
    b: localVault.books.length,
    t: localVault.themes.length,
    c: localVault.cards.map((x) => `${x.id}:${x.updatedAt}`),
    d: localVault.tombstones.length,
    bd: localVault.boards.map((x) => `${x.id}:${x.updatedAt}`),
  });
  const mergedSig = JSON.stringify({
    b: merged.books.length,
    t: merged.themes.length,
    c: merged.cards.map((x) => `${x.id}:${x.updatedAt}`),
    d: merged.tombstones.length,
    bd: merged.boards.map((x) => `${x.id}:${x.updatedAt}`),
  });
  const mergedChanged = localSig !== mergedSig;

  if (remoteVault && mergedChanged) {
    await applyMergedVault(merged);
  }

  if (opts?.pullOnly) {
    return {
      syncedAt: new Date().toISOString(),
      message: mergedChanged
        ? `Pulled updates from ${config.owner}/${config.repo}.`
        : `Already up to date with ${config.owner}/${config.repo}.`,
      mergedChanged,
    };
  }

  const body = {
    message: `sync(not-so-commonplace): ${merged.cards.filter((c) => c.status === 'kept').length} cards (${new Date().toISOString().slice(0, 16)})`,
    content: toBase64Utf8(JSON.stringify(merged, null, 2)),
    branch,
    ...(remoteSha ? { sha: remoteSha } : {}),
  };

  const putRes = await fetchFn(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });

  // Handle simultaneous two-device commit race cleanly: re-fetch, re-merge, retry once
  if (putRes.status === 409 && !opts?.skipRetry) {
    return syncWithGitHub(config, { ...opts, skipRetry: true });
  }

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`GitHub save failed (${putRes.status}): ${errText.slice(0, 140)}`);
  }

  return {
    syncedAt: merged.exportedAt,
    message: remoteSha
      ? `Synced ${merged.cards.filter((c) => c.status !== 'trash').length} highlights with ${config.owner}/${config.repo}.`
      : `Created initial vault in ${config.owner}/${config.repo}.`,
    mergedChanged,
  };
}
