import { describe, expect, it } from 'vitest';
import { stripInlineMarkers } from '../src/components/FormattedQuote';
import { VaultExportSchema, type Card, type TabletopBoard, type VaultExport } from '../src/db/schema';
import { mergeCollectionWithTombstones, mergeVaults } from '../src/features/sync/merge';
import { buildBoardEssayMarkdown } from '../src/features/tabletop/exportEssay';
import {
  parseKindleClippings,
  parseKindleHtmlExport,
  parseKOReaderJson,
  parsePlainHighlights,
  parseReadEraJson,
} from '../src/features/import/clippingsParser';
import { extractTextForQuadPoints, type PdfTextItemLike } from '../src/features/import/pdfExtractor';
import { findEchoes } from '../src/lib/echoes';
import { cleanHighlightText, computeFingerprint } from '../src/lib/text';

describe('cleanHighlightText', () => {
  it('fixes PDF hyphenated line breaks and ligatures', () => {
    expect(cleanHighlightText('A quiet wis-\ndom of \uFB01nding peace.')).toBe(
      'A quiet wisdom of finding peace.',
    );
  });

  it('normalizes extra spaces before punctuation', () => {
    expect(cleanHighlightText('Live   simply ,  slowly .')).toBe('Live simply, slowly.');
  });
});

describe('computeFingerprint', () => {
  it('produces identical hashes regardless of casing or punctuation', async () => {
    const a = await computeFingerprint('Meditations', 'Waste no more time!');
    const b = await computeFingerprint('  meditations ', 'waste no more time');
    expect(a).toBe(b);
  });

  it('differs across distinct quotes', async () => {
    const a = await computeFingerprint('Meditations', 'Quote one');
    const b = await computeFingerprint('Meditations', 'Quote two');
    expect(a).not.toBe(b);
  });

  it('ignores inline highlight and underline markers when fingerprinting', async () => {
    const plain = await computeFingerprint('My Friends', 'Some quiet moment of grace.');
    const marked = await computeFingerprint('My Friends', 'Some ==quiet moment== of __grace__.');
    expect(marked).toBe(plain);
  });
});

describe('extractTextForQuadPoints', () => {
  it('slices mid-line highlights accurately and returns surrounding context', () => {
    const items: PdfTextItemLike[] = [
      { str: 'Before line text. ', transform: [12, 0, 0, 12, 10, 500], width: 100, height: 12 },
      { str: '0123456789ABCDEF', transform: [12, 0, 0, 12, 110, 500], width: 160, height: 12 },
      { str: ' Following words here.', transform: [12, 0, 0, 12, 270, 500], width: 120, height: 12 },
    ];
    // Highlight only middle half of second item: x from 150 to 230
    const quad = [150, 512, 230, 512, 150, 498, 230, 498];
    const result = extractTextForQuadPoints(items, quad);
    expect(result.text).toBe('456789AB');
    expect(result.contextBefore).toContain('Before line text');
    expect(result.contextAfter).toContain('Following words');
  });

  it('orders multi-line highlights top to bottom', () => {
    const items: PdfTextItemLike[] = [
      { str: 'First line', transform: [12, 0, 0, 12, 10, 520], width: 80, height: 12 },
      { str: 'Second line', transform: [12, 0, 0, 12, 10, 500], width: 90, height: 12 },
    ];
    // Deliberately pass bottom line quad first
    const quads = [
      10, 512, 100, 512, 10, 498, 100, 498,
      10, 532, 90, 532, 10, 518, 90, 518,
    ];
    const result = extractTextForQuadPoints(items, quads);
    expect(result.text).toBe('First line Second line');
  });
});

describe('clippings parsers', () => {
  it('parses Kindle My Clippings.txt, flips author names, ignores bookmarks, attaches notes', () => {
    const raw = `\uFEFFMeditations (Aurelius, Marcus)
- Your Highlight on page 42 | Location 500-502 | Added on Monday
The happiness of your life depends upon the quality of your thoughts.
==========
Meditations (Aurelius, Marcus)
- Your Note on page 42 | Location 502 | Added on Monday
Read this every morning.
==========
Meditations (Aurelius, Marcus)
- Your Bookmark on page 43 | Location 510 | Added on Monday
==========`;
    const parsed = parseKindleClippings(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].bookTitle).toBe('Meditations');
    expect(parsed[0].author).toBe('Marcus Aurelius');
    expect(parsed[0].page).toBe(42);
    expect(parsed[0].note).toBe('Read this every morning.');
  });

  it('parses KOReader JSON exports', () => {
    const raw = JSON.stringify({
      title: 'Walden',
      author: 'Henry David Thoreau',
      entries: [
        { text: 'I went to the woods because I wished to live deliberately.', page: 88, chapter: 'Where I Lived' },
      ],
    });
    const parsed = parseKOReaderJson(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].chapter).toBe('Where I Lived');
  });

  it('parses plain markdown blockquote notes', () => {
    const parsed = parsePlainHighlights('> First quote here.\n\n> Second quote here.', 'Book', 'Author');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].text).toBe('First quote here.');
  });

  it('parses Kindle App HTML notebook exports with notes', () => {
    const html = `
      <div class="bookTitle">The Obstacle Is the Way</div>
      <div class="authors">Ryan Holiday</div>
      <div class="noteHeading">Highlight (yellow) - Chapter 1 > Page 18</div>
      <div class="noteText">The impediment to action advances action.</div>
      <div class="noteHeading">Note - Chapter 1 > Page 18</div>
      <div class="noteText">Great reminder for hard weeks.</div>
    `;
    const parsed = parseKindleHtmlExport(html);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].bookTitle).toBe('The Obstacle Is the Way');
    expect(parsed[0].author).toBe('Ryan Holiday');
    expect(parsed[0].page).toBe(18);
    expect(parsed[0].note).toBe('Great reminder for hard weeks.');
  });

  it('parses ReadEra JSON citation exports', () => {
    const raw = JSON.stringify({
      docs: [
        {
          data: { doc_title: 'Walden', doc_authors: 'Thoreau' },
          citations: [{ note_body: 'Simplicity, simplicity, simplicity!', note_page: 91, note_comment: 'Classic.' }],
        },
      ],
    });
    const parsed = parseReadEraJson(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].bookTitle).toBe('Walden');
    expect(parsed[0].page).toBe(91);
    expect(parsed[0].note).toBe('Classic.');
  });
});

describe('mergeCollectionWithTombstones', () => {
  it('keeps the newer copy of conflicting records without losing unique items', () => {
    const local = [
      { id: '1', updatedAt: '2026-01-01T10:00:00Z', val: 'old' },
      { id: '2', updatedAt: '2026-01-02T10:00:00Z', val: 'local-only' },
    ];
    const remote = [
      { id: '1', updatedAt: '2026-01-03T10:00:00Z', val: 'newer-remote' },
      { id: '3', updatedAt: '2026-01-02T10:00:00Z', val: 'remote-only' },
    ];
    const merged = mergeCollectionWithTombstones(local, remote, [], 'card');
    expect(merged).toHaveLength(3);
    expect(merged.find((m) => m.id === '1')?.val).toBe('newer-remote');
  });
});

describe('findEchoes', () => {
  it('only returns strong cross-book echoes with real shared words (never same-book or theme-only filler)', () => {
    const mk = (id: string, bookId: string, text: string, themes: string[]): Card => ({
      id,
      bookId,
      bookTitle: bookId,
      author: bookId,
      text,
      kind: 'quote',
      themes,
      reflection: '',
      favorite: false,
      status: 'kept',
      stockColor: 'cream',
      locator: { type: 'manual' },
      fingerprint: id,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    const target = mk('a', 'b1', 'Solitude teaches quiet courage.', ['loneliness']);
    const cross = mk('b', 'b2', 'In quiet solitude we find calm courage.', ['loneliness']);
    const sameBook = mk('c', 'b1', 'In quiet solitude we find calm courage.', ['loneliness']);
    const themeOnly = mk('d', 'b3', 'Bananas grow on tropical farms.', ['loneliness']);

    const echoes = findEchoes(target, [target, cross, sameBook, themeOnly], 2);
    expect(echoes).toHaveLength(1);
    expect(echoes[0].card.id).toBe('b');
  });
});

describe('VaultExportSchema round-trip safety', () => {
  it('accepts legacy backups with removed fields and preserves inline highlight/underline marks', () => {
    const legacy = {
      schemaVersion: 1,
      exportedAt: '2026-12-24T00:00:00Z',
      books: [
        {
          id: 'b1',
          title: 'My Friends',
          author: 'Frederick Buechner',
          format: 'pdf',
          hasLocalFile: true,
          coverColor: 'amber',
          addedAt: '2026-12-24T00:00:00Z',
          updatedAt: '2026-12-24T00:00:00Z',
          lastImportedAt: '2026-12-24T00:00:00Z', // legacy removed field
        },
      ],
      themes: [
        {
          id: 't1',
          name: 'Friendship',
          stockColor: 'sage',
          description: 'Legacy description', // legacy removed field
          createdAt: '2026-12-24T00:00:00Z',
          updatedAt: '2026-12-24T00:00:00Z',
        },
      ],
      cards: [
        {
          id: 'c1',
          bookId: 'b1',
          bookTitle: 'My Friends',
          author: 'Frederick Buechner',
          text: 'The ==quiet grace== of __old friends__.',
          kind: 'craft',
          themes: ['t1'],
          reflection: 'Keep close.',
          favorite: true,
          status: 'kept',
          stockColor: 'sage',
          locator: { type: 'pdf', page: 12, highlightColor: 'yellow' },
          fingerprint: 'fp_1',
          createdAt: '2026-12-24T00:00:00Z',
          updatedAt: '2026-12-24T00:00:00Z',
        },
      ],
      stats: {
        id: 'stats',
        totalSorted: 5,
        currentStreak: 3, // legacy removed field
      },
    };

    const parsed = VaultExportSchema.parse(legacy);
    expect(parsed.books).toHaveLength(1);
    expect(parsed.cards[0].text).toBe('The ==quiet grace== of __old friends__.');
    expect(stripInlineMarkers(parsed.cards[0].text)).toBe('The quiet grace of old friends.');
    expect(parsed.stats?.totalSorted).toBe(5);
  });
});

describe('mergeVaults with tombstones (Phase 2A)', () => {
  const baseCard = (id: string, updatedAt: string, text = 'Quote'): Card => ({
    id,
    bookId: 'b1',
    bookTitle: 'Book',
    author: 'Author',
    text,
    kind: 'quote',
    themes: [],
    reflection: '',
    favorite: false,
    status: 'kept',
    stockColor: 'cream',
    locator: { type: 'manual' },
    fingerprint: id,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt,
  });

  const baseVault = (overrides: Partial<VaultExport>): VaultExport => ({
    schemaVersion: 2,
    exportedAt: '2026-12-24T00:00:00Z',
    books: [],
    themes: [],
    cards: [],
    boards: [],
    tombstones: [],
    ...overrides,
  });

  it('prevents deleted cards from resurrecting and prunes dangling Tabletop refs', () => {
    const local = baseVault({
      cards: [baseCard('kept', '2026-12-24T10:00:00Z', 'Still here')],
      boards: [
        {
          id: 'bd1',
          title: 'Outline',
          intro: '',
          items: [
            { id: 'i1', cardId: 'deleted', bridgeNote: '', order: 0 },
            { id: 'i2', cardId: 'kept', bridgeNote: 'Bridge', order: 1 },
          ],
          createdAt: '2026-12-24T00:00:00Z',
          updatedAt: '2026-12-24T10:00:00Z',
        },
      ],
      tombstones: [{ id: 'deleted', kind: 'card', deletedAt: '2026-12-24T12:00:00Z' }],
    });
    const remote = baseVault({
      cards: [
        baseCard('deleted', '2026-12-24T08:00:00Z', 'Old copy'),
        baseCard('kept', '2026-12-24T09:00:00Z', 'Older copy'),
      ],
    });

    const merged = mergeVaults(local, remote, Date.parse('2026-12-24T13:00:00Z'));
    expect(merged.cards.map((c) => c.id)).toEqual(['kept']);
    expect(merged.boards[0].items.map((i) => i.cardId)).toEqual(['kept']);
    expect(merged.boards[0].items[0].order).toBe(0);
  });

  it('lets a strictly newer edit beat an older tombstone', () => {
    const local = baseVault({
      tombstones: [{ id: 'c1', kind: 'card', deletedAt: '2026-12-24T08:00:00Z' }],
    });
    const remote = baseVault({
      cards: [baseCard('c1', '2026-12-24T10:00:00Z', 'Revived edit')],
    });
    const merged = mergeVaults(local, remote, Date.parse('2026-12-24T12:00:00Z'));
    expect(merged.cards).toHaveLength(1);
    expect(merged.cards[0].text).toBe('Revived edit');
  });
});

describe('buildBoardEssayMarkdown (Phase 2D)', () => {
  it('generates clean markdown with ordered cards, bridge notes, and numbered sources', () => {
    const cards: Card[] = [
      {
        id: 'c1',
        bookId: 'b1',
        bookTitle: 'Walden',
        author: 'Thoreau',
        text: 'Live ==deliberately==.',
        kind: 'quote',
        themes: [],
        reflection: '',
        favorite: true,
        status: 'kept',
        stockColor: 'sage',
        locator: { type: 'manual', page: 88 },
        fingerprint: 'f1',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];
    const board: TabletopBoard = {
      id: 'bd1',
      title: 'On Stillness',
      intro: 'A quiet morning reflection.',
      items: [{ id: 'i1', cardId: 'c1', bridgeNote: 'This anchors everything.', order: 0 }],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const md = buildBoardEssayMarkdown(board, cards);
    expect(md).toContain('# On Stillness');
    expect(md).toContain('> Live ==deliberately==. [1]');
    expect(md).toContain('This anchors everything.');
    expect(md).toContain('1. *Walden* — Thoreau (p. 88)');
  });
});
