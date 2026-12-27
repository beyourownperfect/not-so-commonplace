import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { CardStockColor } from '../../db/schema';
import { cleanHighlightText, mapPdfColorToStock } from '../../lib/text';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextItemLike {
  str: string;
  transform: number[]; // [scaleX, skewY, skewX, scaleY, x, y]
  width: number;
  height?: number;
  hasEOL?: boolean;
  fontName?: string;
}

/** Glyph widths per font, in thousandths of the font size. */
export type GlyphWidths = Map<string, Map<string, number>>;

export interface ExtractedHighlight {
  text: string;
  note: string;
  page: number;
  quadPoints: number[];
  /** Outline of the whole annotation. Cards imported by older versions stored only this. */
  rect?: number[];
  stockColor: CardStockColor;
  contextBefore: string;
  contextAfter: string;
}

export interface PdfExtractionResult {
  title: string;
  author: string;
  totalPages: number;
  highlights: ExtractedHighlight[];
  looksScanned: boolean;
}

interface QuadBox {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

function toQuadBoxes(quadPoints: number[]): QuadBox[] {
  const boxes: QuadBox[] = [];
  for (let i = 0; i + 7 < quadPoints.length; i += 8) {
    const xs = [quadPoints[i], quadPoints[i + 2], quadPoints[i + 4], quadPoints[i + 6]];
    const ys = [quadPoints[i + 1], quadPoints[i + 3], quadPoints[i + 5], quadPoints[i + 7]];
    boxes.push({
      xMin: Math.min(...xs),
      xMax: Math.max(...xs),
      yMin: Math.min(...ys),
      yMax: Math.max(...ys),
    });
  }
  // Reading order: top to bottom (PDF origin is bottom-left), then left to right
  return boxes.sort((a, b) => (Math.abs(b.yMax - a.yMax) > 4 ? b.yMax - a.yMax : a.xMin - b.xMin));
}

/**
 * Join words split by a hyphen at a line end, but only when the joined word also appears on the
 * page. Otherwise the hyphen is kept, so real compounds ("thirty-\nnine") are never altered.
 */
function joinLineEndHyphens(raw: string, items: PdfTextItemLike[]): string {
  if (!/-[ \t]*\n/.test(raw)) return raw;
  const pageWords = new Set(
    items
      .map((i) => i.str + (i.hasEOL ? '\n' : ''))
      .join('')
      .toLowerCase()
      .match(/\p{L}+/gu) ?? [],
  );
  return raw.replace(/(\p{L}+)-[ \t]*\n\s*(\p{L}+)/gu, (_match, head: string, tail: string) =>
    pageWords.has(`${head}${tail}`.toLowerCase()) ? `${head}${tail}` : `${head}-${tail}`,
  );
}

/**
 * Left edge of every character in a text item, plus the right edge of the last one.
 * Uses the font's real glyph widths when known and gives any leftover width to the spaces, which
 * is where justified text stretches.
 */
function characterEdges(item: PdfTextItemLike, widths?: GlyphWidths): number[] {
  const chars = Array.from(item.str);
  const x = item.transform[4];
  const total = Math.max(item.width || 0, 0.1);
  const font = item.fontName ? widths?.get(item.fontName) : undefined;
  const size = Math.hypot(item.transform[0], item.transform[1]) || 1;
  const measured = chars.map((c) => font?.get(c));

  let sizes = chars.map(() => total / chars.length);
  if (measured.every((w, i) => w !== undefined || /\s/.test(chars[i]))) {
    const natural = chars.map((_, i) => ((measured[i] ?? 250) * size) / 1000);
    const sum = natural.reduce((acc, w) => acc + w, 0);
    const spaces = chars.filter((c) => /\s/.test(c)).length;
    const slack = total - sum;
    if (spaces > 0 && slack > -spaces * size * 0.2) {
      sizes = natural.map((w, i) => (/\s/.test(chars[i]) ? w + slack / spaces : w));
    } else if (sum > 0) {
      sizes = natural.map((w) => (w * total) / sum);
    }
  }

  const edges = [x];
  for (const w of sizes) edges.push(edges[edges.length - 1] + w);
  return edges;
}

/** Mark the characters of one item that lie under a highlight, never cutting a word in half. */
function selectCharacters(
  item: PdfTextItemLike,
  boxes: QuadBox[],
  widths?: GlyphWidths,
): boolean[] {
  const chars = Array.from(item.str);
  const selected = chars.map(() => false);
  const y = item.transform[5];
  const h = item.height && item.height > 0 ? item.height : Math.abs(item.transform[3]) || 10;
  // A line belongs to a box only if the middle of its lowercase letters is inside the box, so the
  // line above or below is never picked up by a box that merely touches it
  const middle = y + h * 0.3;
  const onLine = boxes.filter((b) => middle >= b.yMin && middle <= b.yMax);
  if (onLine.length === 0) return selected;

  const edges = characterEdges(item, widths);
  chars.forEach((_, i) => {
    const centre = (edges[i] + edges[i + 1]) / 2;
    selected[i] = onLine.some((b) => centre >= b.xMin && centre <= b.xMax);
  });

  // Snap a partly covered word to all or nothing, by how much of it is covered
  for (let start = 0; start < chars.length; start++) {
    if (!/[\p{L}\p{M}\p{N}]/u.test(chars[start])) continue;
    let end = start;
    while (end + 1 < chars.length && /[\p{L}\p{M}\p{N}'’]/u.test(chars[end + 1])) end++;
    let covered = 0;
    for (let i = start; i <= end; i++) if (selected[i]) covered += edges[i + 1] - edges[i];
    const keep = covered >= (edges[end + 1] - edges[start]) / 2;
    for (let i = start; i <= end; i++) selected[i] = keep;
    start = end;
  }
  return selected;
}

/**
 * Pure, unit-testable extractor that reads exactly the words under a highlight's quadPoints, in
 * page order and each at most once, with short before/after context for backtracking.
 */
export function extractTextForQuadPoints(
  items: PdfTextItemLike[],
  quadPoints: number[],
  widths?: GlyphWidths,
): { text: string; contextBefore: string; contextAfter: string } {
  const boxes = toQuadBoxes(quadPoints);
  const picked: { idx: number; mask: boolean[]; box: number }[] = [];
  if (boxes.length > 0) {
    items.forEach((item, idx) => {
      if (!item.str.trim()) return;
      const mask = selectCharacters(item, boxes, widths);
      if (!mask.includes(true)) return;
      const middle = item.transform[5] + (item.height || Math.abs(item.transform[3]) || 10) * 0.3;
      const box = boxes.findIndex((b) => middle >= b.yMin && middle <= b.yMax);
      picked.push({ idx, mask, box });
    });
  }
  if (picked.length === 0) return { text: '', contextBefore: '', contextAfter: '' };

  // Follow the highlight's own line order; within one box keep the order of the page
  const ordered = [...picked].sort((a, b) => a.box - b.box || a.idx - b.idx);

  let raw = '';
  let previous: PdfTextItemLike | null = null;
  let previousIdx = -1;
  for (const { idx, mask } of ordered) {
    const item = items[idx];
    if (previous) {
      const newLine =
        Math.abs(previous.transform[5] - item.transform[5]) > (item.height || 10) * 0.5;
      const between = items.slice(Math.min(previousIdx, idx) + 1, Math.max(previousIdx, idx));
      const gap = item.transform[4] - (previous.transform[4] + previous.width);
      if (newLine || previous.hasEOL) raw += '\n';
      else if (between.some((i) => /\s/.test(i.str)) || gap > (item.height || 10) * 0.15) raw += ' ';
    }
    raw += Array.from(item.str)
      .filter((_, i) => mask[i])
      .join('');
    previous = item;
    previousIdx = idx;
  }
  const text = cleanHighlightText(joinLineEndHyphens(raw, items));

  const flow = (list: PdfTextItemLike[]) =>
    list.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('');
  const first = picked[0];
  const last = picked[picked.length - 1];
  const firstChars = Array.from(items[first.idx].str);
  const lastChars = Array.from(items[last.idx].str);
  const contextBefore = cleanHighlightText(
    flow(items.slice(Math.max(0, first.idx - 14), first.idx)) +
      firstChars.slice(0, first.mask.indexOf(true)).join(''),
  ).slice(-140);
  const contextAfter = cleanHighlightText(
    lastChars.slice(last.mask.lastIndexOf(true) + 1).join('') +
      (items[last.idx].hasEOL ? '\n' : '') +
      flow(items.slice(last.idx + 1, last.idx + 15)),
  ).slice(0, 140);

  return { text, contextBefore, contextAfter };
}

/** Collect the widths of the glyphs a page actually draws, so highlights can be cut precisely. */
async function readGlyphWidths(page: pdfjsLib.PDFPageProxy): Promise<GlyphWidths> {
  const widths: GlyphWidths = new Map();
  try {
    const { fnArray, argsArray } = await page.getOperatorList();
    const { OPS } = pdfjsLib;
    const stack: string[] = [];
    let font = '';
    fnArray.forEach((fn, i) => {
      if (fn === OPS.save) stack.push(font);
      else if (fn === OPS.restore) font = stack.pop() ?? font;
      else if (fn === OPS.setFont) font = String(argsArray[i][0]);
      else if (fn === OPS.showText) {
        const map = widths.get(font) ?? new Map<string, number>();
        widths.set(font, map);
        for (const glyph of argsArray[i][0] as unknown[]) {
          const g = glyph as { unicode?: string; width?: number } | null;
          if (g && typeof g === 'object' && g.unicode && typeof g.width === 'number') {
            // A ligature is reported as one glyph but read as several characters
            const letters = Array.from(g.unicode.normalize('NFKC'));
            for (const c of letters) if (!map.has(c)) map.set(c, g.width / letters.length);
          }
        }
      }
    });
  } catch {
    // Fall back to evenly spaced characters
  }
  return widths;
}

function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function extractPdfHighlights(file: File): Promise<PdfExtractionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const doc = await loadingTask.promise;

  try {
    let metaTitle = '';
    let metaAuthor = '';
    try {
      const meta = await doc.getMetadata();
      const info = meta.info as Record<string, unknown> | undefined;
      if (typeof info?.Title === 'string' && info.Title.trim()) metaTitle = info.Title.trim();
      if (typeof info?.Author === 'string' && info.Author.trim()) metaAuthor = info.Author.trim();
    } catch {
      // ignore missing metadata
    }

    const highlights: ExtractedHighlight[] = [];
    let totalTextItems = 0;

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const annotations = await page.getAnnotations();

      const relevant = annotations.filter((ann) => {
        const subtype = String((ann as { subtype?: string }).subtype ?? '');
        return subtype === 'Highlight' || subtype === 'Underline' || subtype === 'Text';
      });

      // Fetch text content at most once per page (either for highlights or scanned-PDF probe)
      if (relevant.length === 0 && pageNum > 5) continue;

      const textContent = await page.getTextContent();
      totalTextItems += textContent.items.length;

      if (relevant.length === 0) continue;

      const textItems: PdfTextItemLike[] = [];
      for (const item of textContent.items) {
        if ('str' in item && 'transform' in item) {
          textItems.push({
            str: item.str,
            transform: item.transform,
            width: item.width,
            height: item.height,
            hasEOL: item.hasEOL,
            fontName: item.fontName,
          });
        }
      }

      const widths = await readGlyphWidths(page);

      for (const ann of relevant) {
        const raw = ann as {
          subtype?: string;
          quadPoints?: ArrayLike<number> | null; // pdf.js returns a Float32Array
          rect?: number[];
          contents?: string;
          contentsObj?: { str?: string };
          color?: number[];
        };

        const note = cleanHighlightText(raw.contentsObj?.str ?? raw.contents ?? '');
        const color = mapPdfColorToStock(raw.color);

        // Build quadPoints from annotation or fall back to rect box
        let rect: number[] | undefined;
        if (raw.rect && raw.rect.length === 4) {
          const [x1, y1, x2, y2] = Array.from(raw.rect, Number);
          rect = [x1, y2, x2, y2, x1, y1, x2, y1];
        }
        const quads =
          raw.quadPoints && raw.quadPoints.length >= 8
            ? Array.from(raw.quadPoints, Number)
            : (rect ?? []);

        if (raw.subtype === 'Text') {
          if (note) {
            highlights.push({
              text: note,
              note: '',
              page: pageNum,
              quadPoints: quads,
              rect,
              stockColor: color,
              contextBefore: '',
              contextAfter: '',
            });
          }
          continue;
        }

        const extracted = extractTextForQuadPoints(textItems, quads, widths);
        const finalText = extracted.text || note;
        if (!finalText) continue;

        highlights.push({
          text: finalText,
          note: extracted.text ? note : '',
          page: pageNum,
          quadPoints: quads,
          rect,
          stockColor: color,
          contextBefore: extracted.contextBefore,
          contextAfter: extracted.contextAfter,
        });
      }
    }

    return {
      title: metaTitle || titleFromFileName(file.name) || 'Untitled Book',
      author: metaAuthor || 'Unknown Author',
      totalPages: doc.numPages,
      highlights,
      looksScanned: totalTextItems === 0 && doc.numPages > 0,
    };
  } finally {
    await doc.destroy();
  }
}

export { pdfjsLib };
