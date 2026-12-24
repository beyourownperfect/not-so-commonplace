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
}

export interface ExtractedHighlight {
  text: string;
  note: string;
  page: number;
  quadPoints: number[];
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
 * Pure, unit-testable extractor that slices text items precisely against PDF highlight quadPoints
 * and grabs gentle before/after context snippets from the same page for backtracking.
 */
export function extractTextForQuadPoints(
  items: PdfTextItemLike[],
  quadPoints: number[],
): { text: string; contextBefore: string; contextAfter: string } {
  const boxes = toQuadBoxes(quadPoints);
  if (boxes.length === 0 || items.length === 0) {
    return { text: '', contextBefore: '', contextAfter: '' };
  }

  let firstMatchIdx = -1;
  let lastMatchIdx = -1;
  const lineParts: string[] = [];

  for (const box of boxes) {
    const parts: string[] = [];
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      if (!item.str) continue;

      const x = item.transform[4];
      const y = item.transform[5];
      const w = Math.max(item.width || 0, 0.1);
      const h = item.height && item.height > 0 ? item.height : Math.abs(item.transform[3]) || 10;

      // Vertical band intersection (generous 25% padding for descenders/ascenders)
      const yOverlap = Math.min(y + h, box.yMax) - Math.max(y, box.yMin - h * 0.25);
      if (yOverlap <= h * 0.15) continue;

      // Horizontal overlap check
      const xStart = Math.max(x, box.xMin);
      const xEnd = Math.min(x + w, box.xMax);
      if (xEnd <= xStart) continue;

      // Sub-item character slicing for mid-line highlights!
      let slice = item.str;
      if (item.str.length > 1 && w > 0) {
        const startRatio = Math.max(0, (box.xMin - x) / w);
        const endRatio = Math.min(1, (box.xMax - x) / w);
        if (startRatio > 0.03 || endRatio < 0.97) {
          const charStart = Math.max(0, Math.floor(startRatio * item.str.length));
          const charEnd = Math.min(item.str.length, Math.ceil(endRatio * item.str.length));
          slice = item.str.slice(charStart, charEnd);
        }
      }

      if (slice.trim().length > 0 || parts.length > 0) {
        parts.push(slice);
        if (firstMatchIdx === -1 || idx < firstMatchIdx) firstMatchIdx = idx;
        if (idx > lastMatchIdx) lastMatchIdx = idx;
      }
    }
    if (parts.length > 0) {
      lineParts.push(parts.join(''));
    }
  }

  const text = cleanHighlightText(lineParts.join(' '));

  let contextBefore = '';
  let contextAfter = '';
  if (firstMatchIdx > 0) {
    const start = Math.max(0, firstMatchIdx - 14);
    contextBefore = cleanHighlightText(
      items
        .slice(start, firstMatchIdx)
        .map((i) => i.str + (i.hasEOL ? ' ' : ''))
        .join(''),
    ).slice(-140);
  }
  if (lastMatchIdx >= 0 && lastMatchIdx < items.length - 1) {
    const end = Math.min(items.length, lastMatchIdx + 15);
    contextAfter = cleanHighlightText(
      items
        .slice(lastMatchIdx + 1, end)
        .map((i) => i.str + (i.hasEOL ? ' ' : ''))
        .join(''),
    ).slice(0, 140);
  }

  return { text, contextBefore, contextAfter };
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
          });
        }
      }

      for (const ann of relevant) {
        const raw = ann as {
          subtype?: string;
          quadPoints?: number[];
          rect?: number[];
          contents?: string;
          contentsObj?: { str?: string };
          color?: number[];
        };

        const note = cleanHighlightText(raw.contentsObj?.str ?? raw.contents ?? '');
        const color = mapPdfColorToStock(raw.color);

        // Build quadPoints from annotation or fall back to rect box
        let quads: number[] = [];
        if (Array.isArray(raw.quadPoints) && raw.quadPoints.length >= 8) {
          quads = raw.quadPoints.map(Number);
        } else if (Array.isArray(raw.rect) && raw.rect.length === 4) {
          const [x1, y1, x2, y2] = raw.rect.map(Number);
          quads = [x1, y2, x2, y2, x1, y1, x2, y1];
        }

        if (raw.subtype === 'Text') {
          if (note) {
            highlights.push({
              text: note,
              note: '',
              page: pageNum,
              quadPoints: quads,
              stockColor: color,
              contextBefore: '',
              contextAfter: '',
            });
          }
          continue;
        }

        const extracted = extractTextForQuadPoints(textItems, quads);
        const finalText = extracted.text || note;
        if (!finalText) continue;

        highlights.push({
          text: finalText,
          note: extracted.text ? note : '',
          page: pageNum,
          quadPoints: quads,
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
