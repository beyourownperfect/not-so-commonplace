import { cleanHighlightText } from '../../lib/text';

export interface ParsedHighlight {
  bookTitle: string;
  author: string;
  text: string;
  note: string;
  page?: number;
  chapter?: string;
}

/**
 * Parse Kindle "My Clippings.txt" format cleanly, ignoring bookmarks and pairing notes with highlights.
 */
export function parseKindleClippings(rawContent: string): ParsedHighlight[] {
  const clean = rawContent.replace(/^\uFEFF/, '');
  const entries = clean.split(/={5,}\r?\n?/).map((e) => e.trim()).filter(Boolean);
  const results: ParsedHighlight[] = [];

  for (const entry of entries) {
    const lines = entry.split(/\r?\n/).map((l) => l.trim());
    if (lines.length < 3) continue;

    const headerLine = lines[0];
    const metaLine = lines[1];
    const body = cleanHighlightText(lines.slice(2).join('\n'));
    if (!body) continue;

    if (/your bookmark/i.test(metaLine)) continue;

    // Extract "Title (Author Name)" from the last parenthetical group
    let bookTitle = headerLine;
    let author = 'Unknown Author';
    const match = headerLine.match(/^(.*)\(([^()]+)\)\s*$/);
    if (match) {
      bookTitle = match[1].trim();
      author = match[2].trim();
      // Flip "Last, First" -> "First Last" when unambiguous
      if (/^[^,]+,\s*[^,]+$/.test(author)) {
        const [last, first] = author.split(',').map((s) => s.trim());
        author = `${first} ${last}`;
      }
    }

    const pageMatch = metaLine.match(/page\s+(\d+)/i);
    const page = pageMatch ? parseInt(pageMatch[1], 10) : undefined;

    const isNote = /your note/i.test(metaLine);
    if (isNote && results.length > 0 && results[results.length - 1].bookTitle === bookTitle) {
      const prev = results[results.length - 1];
      prev.note = prev.note ? `${prev.note}\n${body}` : body;
      continue;
    }

    results.push({
      bookTitle: bookTitle || 'Untitled Book',
      author: author || 'Unknown Author',
      text: body,
      note: '',
      page,
    });
  }

  return results;
}

/**
 * Parse KOReader JSON export files (highlights grouped by chapter/entries).
 */
export function parseKOReaderJson(rawContent: string): ParsedHighlight[] {
  const data = JSON.parse(rawContent) as Record<string, unknown>;
  const bookTitle = String(data.title ?? data.book ?? 'Untitled Book').trim();
  const author = String(data.author ?? 'Unknown Author').trim();
  const entries = Array.isArray(data.entries)
    ? data.entries
    : Array.isArray(data.highlights)
      ? data.highlights
      : [];

  const results: ParsedHighlight[] = [];
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = cleanHighlightText(String(obj.text ?? obj.quote ?? ''));
    if (!text) continue;
    results.push({
      bookTitle,
      author,
      text,
      note: cleanHighlightText(String(obj.note ?? obj.comment ?? '')),
      page: typeof obj.page === 'number' ? obj.page : undefined,
      chapter: typeof obj.chapter === 'string' ? obj.chapter : undefined,
    });
  }
  return results;
}

/**
 * Parse Markdown blockquotes or plain paragraphs (each blank-line block becomes a highlight).
 */
export function parsePlainHighlights(
  rawContent: string,
  defaultTitle: string,
  defaultAuthor: string,
): ParsedHighlight[] {
  const blocks = rawContent
    .replace(/^\uFEFF/, '')
    .split(/\r?\n\s*\r?\n+/)
    .map((b) =>
      cleanHighlightText(
        b
          .split(/\r?\n/)
          .map((l) => l.replace(/^>\s?/, '').replace(/^[-*]\s+/, ''))
          .join('\n'),
      ),
    )
    .filter((b) => b.length >= 6 && !/^#+\s/.test(b) && !/^---+$/.test(b));

  return blocks.map((text) => ({
    bookTitle: defaultTitle || 'Untitled Book',
    author: defaultAuthor || 'Unknown Author',
    text,
    note: '',
  }));
}

/**
 * Parse Kindle App "Export Notes" HTML email/download files cleanly (works without DOMParser in Node too!).
 */
export function parseKindleHtmlExport(rawContent: string): ParsedHighlight[] {
  const stripTags = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  const titleMatch = rawContent.match(/class=["'][^"']*bookTitle[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const authorMatch = rawContent.match(/class=["'][^"']*authors[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const bookTitle = cleanHighlightText(stripTags(titleMatch?.[1] ?? 'Untitled Kindle Book'));
  const author = cleanHighlightText(stripTags(authorMatch?.[1] ?? 'Unknown Author'));

  const results: ParsedHighlight[] = [];
  const blockRe =
    /class=["'][^"']*(noteHeading|noteText)[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;

  let currentPage: number | undefined;
  let currentChapter: string | undefined;
  let nextIsNote = false;
  let match: RegExpExecArray | null;

  while ((match = blockRe.exec(rawContent)) !== null) {
    const kind = match[1].toLowerCase();
    const text = cleanHighlightText(stripTags(match[2]));
    if (!text) continue;

    if (kind === 'noteheading') {
      nextIsNote = /^note\b/i.test(text);
      const pageM = text.match(/page\s+(\d+)/i);
      currentPage = pageM ? parseInt(pageM[1], 10) : undefined;
      const chapM = text.match(/-\s*([^>]+?)(?:\s*>\s*page|\s*>\s*location|$)/i);
      currentChapter = chapM ? chapM[1].trim() : undefined;
    } else if (kind === 'notetext') {
      if (nextIsNote && results.length > 0) {
        const prev = results[results.length - 1];
        prev.note = prev.note ? `${prev.note}\n${text}` : text;
      } else {
        results.push({
          bookTitle,
          author,
          text,
          note: '',
          page: currentPage,
          chapter: currentChapter,
        });
      }
      nextIsNote = false;
    }
  }

  return results;
}

/**
 * Parse ReadEra quote/note JSON export files (from ReadEra backup/share).
 */
export function parseReadEraJson(rawContent: string): ParsedHighlight[] {
  const data = JSON.parse(rawContent) as Record<string, unknown>;
  const docs = Array.isArray(data.docs) ? data.docs : [];
  const results: ParsedHighlight[] = [];

  for (const doc of docs) {
    if (!doc || typeof doc !== 'object') continue;
    const d = doc as Record<string, unknown>;
    const meta = (d.data && typeof d.data === 'object' ? d.data : d) as Record<string, unknown>;
    const bookTitle = cleanHighlightText(String(meta.doc_title ?? meta.title ?? 'Untitled Book'));
    const author = cleanHighlightText(String(meta.doc_authors ?? meta.author ?? 'Unknown Author'));
    const citations = Array.isArray(d.citations) ? d.citations : Array.isArray(meta.citations) ? meta.citations : [];

    for (const cit of citations) {
      if (!cit || typeof cit !== 'object') continue;
      const c = cit as Record<string, unknown>;
      const text = cleanHighlightText(String(c.note_body ?? c.body ?? c.text ?? ''));
      if (!text) continue;
      results.push({
        bookTitle,
        author,
        text,
        note: cleanHighlightText(String(c.note_comment ?? c.comment ?? '')),
        page: typeof c.note_page === 'number' ? c.note_page : undefined,
      });
    }
  }
  return results;
}

/**
 * Auto-detect highlight file format and parse into structured cards.
 */
export function parseCompanionHighlightFile(
  fileName: string,
  content: string,
  fallbackTitle: string,
  fallbackAuthor: string,
): ParsedHighlight[] {
  if (/\.html?$/i.test(fileName) || /class=["'][^"']*noteText/i.test(content)) {
    const htmlParsed = parseKindleHtmlExport(content);
    if (htmlParsed.length > 0) return htmlParsed;
  }
  if (/\.json$/i.test(fileName)) {
    try {
      const readEraParsed = parseReadEraJson(content);
      if (readEraParsed.length > 0) return readEraParsed;
      const parsed = parseKOReaderJson(content);
      if (parsed.length > 0) return parsed;
    } catch {
      // fall through
    }
  }
  if (/={5,}/.test(content) && /Your (Highlight|Note|Bookmark)/i.test(content)) {
    return parseKindleClippings(content);
  }
  return parsePlainHighlights(content, fallbackTitle, fallbackAuthor);
}
