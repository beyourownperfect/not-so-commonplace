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
import { findBookIdByPositions, planPdfImport } from '../src/features/import/pdfRepair';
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
      { str: 'ab cdef ghij klm', transform: [12, 0, 0, 12, 110, 500], width: 160, height: 12 },
      { str: ' Following words here.', transform: [12, 0, 0, 12, 270, 500], width: 120, height: 12 },
    ];
    // Highlight only the middle of the second item, slightly off the word edges
    const quad = [143, 512, 228, 512, 143, 498, 228, 498];
    const result = extractTextForQuadPoints(items, quad);
    expect(result.text).toBe('cdef ghij');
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

describe('PDF highlights saved as one box over several lines', () => {
  const lines = ['He was thirty-', 'nine and always', 'sought wis-', 'dom.', 'Wisdom waited.'];
  const items: PdfTextItemLike[] = lines.map((str, i) => ({
    str,
    transform: [12, 0, 0, 12, 72, 700 - i * 18],
    width: 300,
    height: 12,
    hasEOL: true,
  }));
  const quad = [72, 714, 372, 714, 72, 644, 372, 644];

  it('keeps a space at line ends, keeps real hyphens and joins split words', () => {
    expect(extractTextForQuadPoints(items, quad).text).toBe(
      'He was thirty-nine and always sought wisdom.',
    );
  });

  it('handles a line end reported as its own empty item', () => {
    const split = items.flatMap((i) => [
      { ...i, hasEOL: false },
      { ...i, str: '', width: 0, hasEOL: true },
    ]);
    expect(extractTextForQuadPoints(split, quad).text).toBe(
      'He was thirty-nine and always sought wisdom.',
    );
  });
});

describe('exact highlight boundaries', () => {
  const line = (str: string, row: number): PdfTextItemLike => ({
    str,
    transform: [14, 0, 0, 14, 72, 700 - row * 18],
    width: str.length * 7,
    height: 14,
    hasEOL: true,
  });
  const items = [
    line('The day began. She opened the', 0),
    line('window and let the sea in. Then', 1),
    line('nothing happened for a week.', 2),
  ];
  // Tall line boxes that touch their neighbours, as PDF readers draw them
  const box = (row: number, from: number, to: number) => {
    const [x1, x2] = [72 + from * 7, 72 + to * 7];
    const [top, bottom] = [700 - row * 18 + 14, 700 - row * 18 - 6];
    return [x1, top, x2, top, x1, bottom, x2, bottom];
  };

  it('starts and ends on the highlighted words, not at the line edges', () => {
    const result = extractTextForQuadPoints(items, [...box(0, 15, 29), ...box(1, 0, 26)]);
    expect(result.text).toBe('She opened the window and let the sea in.');
    expect(result.contextBefore).toBe('The day began.');
    expect(result.contextAfter).toBe('Then nothing happened for a week.');
  });

  it('reads each word once when boxes overlap', () => {
    const result = extractTextForQuadPoints(items, [...box(1, 0, 26), ...box(1, 0, 26)]);
    expect(result.text).toBe('window and let the sea in.');
  });

  it('keeps or drops a partly covered word as a whole', () => {
    expect(extractTextForQuadPoints(items, box(0, 16, 25.4)).text).toBe('She opened');
  });
});

describe('planPdfImport', () => {
  const book = { id: 'b1', title: 'Book' };
  const quadAt = (n: number) => [72, 100 + n, 372, 100 + n, 72, 60 + n, 372, 60 + n];
  const highlight = (n: number, text: string) => ({
    text,
    note: '',
    page: 1,
    quadPoints: quadAt(n),
    stockColor: 'cream' as const,
    contextBefore: '',
    contextAfter: '',
  });
  const card = async (n: number, text: string, patch: Partial<Card> = {}): Promise<Card> => ({
    id: `c${n}`,
    bookId: 'b1',
    bookTitle: 'Book',
    author: 'Author',
    text,
    kind: 'quote',
    themes: [],
    reflection: '',
    favorite: false,
    status: 'inbox',
    stockColor: 'cream',
    locator: { type: 'pdf', page: 1, quadPoints: quadAt(n) },
    fingerprint: await computeFingerprint('Book', text),
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...patch,
  });

  it('repairs untouched cards, leaves edited and trashed ones, and adds no duplicates', async () => {
    const cards = [
      await card(1, 'We alwaysmiss it.'),
      await card(2, 'My own trimmed words.', {
        status: 'kept',
        fingerprint: await computeFingerprint('Book', 'Then mytrimmed words.'),
      }),
      await card(3, 'Let thisgo.', { status: 'trash' }),
    ];
    const highlights = [
      highlight(1, 'We always miss it.'),
      highlight(2, 'Then my trimmed words.'),
      highlight(3, 'Let this go.'),
      highlight(4, 'A brand new line.'),
    ];
    const plan = await planPdfImport(book, highlights, cards);
    expect(plan.repairs.map((r) => [r.id, r.text])).toEqual([['c1', 'We always miss it.']]);
    expect(plan.fresh.map((f) => f.highlight.text)).toEqual(['A brand new line.']);
  });

  it('never repairs a card whose letters differ from the page', async () => {
    const plan = await planPdfImport(
      book,
      [highlight(1, 'Different words entirely.')],
      [await card(1, 'We alwaysmiss it.')],
    );
    expect(plan).toEqual({ fresh: [], repairs: [], repeats: [] });
  });

  it('trims cards that older versions read from whole lines', async () => {
    const old = await card(1, 'The day began. She opened thewindow. Then');
    const exact = {
      ...highlight(1, 'She opened the window.'),
      quadPoints: [120, 101, 372, 101, 120, 81, 372, 81, 72, 81, 200, 81, 72, 61, 200, 61],
      rect: quadAt(1),
    };
    const plan = await planPdfImport(book, [exact], [old]);
    expect(plan.fresh).toEqual([]);
    expect(plan.repairs[0]).toMatchObject({ id: 'c1', text: 'She opened the window.' });
    expect(plan.repairs[0].locator.quadPoints).toEqual(exact.quadPoints);

    const { id: _id, previousText: _previous, ...patch } = plan.repairs[0];
    const again = await planPdfImport(book, [exact], [{ ...old, ...patch }]);
    expect(again).toEqual({ fresh: [], repairs: [], repeats: [] });
  });

  it('keeps two highlights that share one outline as two cards', async () => {
    const first = { ...highlight(1, 'She opened the window.'), rect: quadAt(1), quadPoints: quadAt(500) };
    const second = { ...highlight(1, 'Nothing happened.'), rect: quadAt(1), quadPoints: quadAt(600) };
    const old = await card(1, 'She opened thewindow. Nothing happened.');
    const plan = await planPdfImport(book, [first, second], [old]);
    expect(plan.repairs).toHaveLength(1);
    expect(plan.fresh.map((f) => f.highlight.text)).toEqual(['Nothing happened.']);
  });

  it('drops a highlight repeated inside a longer one, but never one with a note', async () => {
    const long = { ...highlight(0, 'We always miss it when it is gone.'), quadPoints: quadAt(0) };
    const repeat = { ...highlight(2, 'miss it when'), quadPoints: quadAt(2) };
    const plan = await planPdfImport(book, [long, repeat], [await card(2, 'miss it when')]);
    expect(plan.repeats.map((r) => r.id)).toEqual(['c2']);
    expect(plan.fresh.map((f) => f.highlight.text)).toEqual([long.text]);

    const noted = await planPdfImport(book, [long, { ...repeat, note: 'Mine' }], []);
    expect(noted.fresh).toHaveLength(2);
  });

  it('keeps one live card when the same highlight was made twice, however often it is imported', async () => {
    const twice = [highlight(1, 'She opened the window.'), highlight(1, 'She opened the window.')];
    const live = await card(1, 'She opened the window.');
    const trashed = { ...live, id: 'c9', status: 'trash' as const };
    const nothing = { fresh: [], repairs: [], repeats: [] };
    expect(await planPdfImport(book, twice, [live])).toEqual(nothing);
    expect(await planPdfImport(book, twice, [live, trashed])).toEqual(nothing);
    expect(await planPdfImport(book, twice, [trashed, live])).toEqual(nothing);
  });

  it('recognises a renamed PDF by its highlight positions', async () => {
    const cards = await Promise.all([1, 2, 3].map((n) => card(n, `Text ${n}`)));
    expect(findBookIdByPositions([1, 2, 3].map((n) => highlight(n, 'x')), cards)).toBe('b1');
    expect(findBookIdByPositions([7, 8, 9].map((n) => highlight(n, 'x')), cards)).toBeNull();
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

  it('puts your own words before the quote they are about', () => {
    const card = {
      id: 'c1', bookId: 'b1', bookTitle: 'Made Up', author: 'Nobody', text: 'An invented line.', kind: 'quote',
      themes: [], reflection: 'What I make of it.', favorite: false, status: 'kept', stockColor: 'sage',
      locator: { type: 'manual' }, fingerprint: 'f1', createdAt: '', updatedAt: '',
    } satisfies Card;
    const md = buildBoardEssayMarkdown(
      { id: 'bd', title: 'T', intro: '', createdAt: '', updatedAt: '', items: [{ id: 'i1', cardId: 'c1', bridgeNote: '', order: 0 }] },
      [card],
    );
    expect(md).toContain('What I make of it.\n\n> An invented line. [1]');
  });
});
