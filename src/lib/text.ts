import type { CardStockColor } from '../db/schema';

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Clean messy PDF/e-reader extracted highlights while preserving meaning and rhythm.
 */
export function cleanHighlightText(raw: string): string {
  return raw
    // Join soft hyphenated line breaks typical of PDFs ("wis-\ndom" -> "wisdom")
    .replace(/([A-Za-z])-\s*\r?\n\s*([a-z])/g, '$1$2')
    // Normalize ligatures
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    // Collapse internal line breaks into single spaces unless double newline paragraph break
    .replace(/\r?\n\s*\r?\n/g, '\n\n')
    .replace(/(?<!\n)\r?\n(?!\n)/g, ' ')
    // Collapse repeated spaces/tabs
    .replace(/[ \t]{2,}/g, ' ')
    // Tidy spaces before punctuation
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

/**
 * Deterministic fingerprint for duplicate highlight detection when re-uploading books.
 */
export async function computeFingerprint(bookTitle: string, text: string): Promise<string> {
  const normalized = `${bookTitle.toLowerCase().trim()}|${text
    .replace(/==([^=\n]+)==/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;

  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
  }

  // Pure JS FNV-1a 64-bit fallback (browser-safe, no node: imports)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822507);
  }
  return `fnv_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function pickCoverColor(seed: string): CardStockColor {
  const options: CardStockColor[] = ['rose', 'sage', 'sky', 'lavender', 'amber', 'cream'];
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return options[sum % options.length];
}

export function mapPdfColorToStock(rgb?: number[]): CardStockColor {
  if (!rgb || rgb.length < 3) return 'cream';
  // PDF colors can be 0..1 floats or 0..255 ints
  const scale = rgb.some((v) => v > 1) ? 1 / 255 : 1;
  const r = rgb[0] * scale;
  const g = rgb[1] * scale;
  const b = rgb[2] * scale;

  if (r > 0.75 && g > 0.65 && b < 0.55) return 'amber'; // classic yellow
  if (r > 0.7 && g < 0.65 && b < 0.65) return 'rose'; // pink/red
  if (g > r && g > b && g > 0.55) return 'sage'; // green
  if (b > r && b >= g && b > 0.55) return r > 0.55 ? 'lavender' : 'sky'; // purple / blue
  return 'cream';
}

/** Two versions of the reader's own words. Neither is dropped unless the other contains it. */
export function bothNotes(stored: string, typed: string): string {
  if (stored.includes(typed.trim())) return stored;
  if (typed.includes(stored.trim())) return typed;
  return `${stored.trimEnd()}\n\n${typed}`;
}

/**
 * What to store when a text typed over `from` is saved. If the stored text has changed since, as
 * when a sync arrives while the reader types, the new words are kept beside the change.
 */
export function laidOver(stored: string, from: string, typed: string): string {
  if (stored === from) return typed;
  if (from.trim() && stored.includes(from)) return stored.replace(from, () => typed);
  return bothNotes(stored, typed);
}
