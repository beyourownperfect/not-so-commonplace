import JSZip from 'jszip';
import { cleanHighlightText } from '../../lib/text';

export interface EpubChapter {
  index: number;
  title: string;
  paragraphs: string[];
}

export interface ParsedEpub {
  title: string;
  author: string;
  chapters: EpubChapter[];
}

function resolveRelativePath(basePath: string, relative: string): string {
  const baseParts = basePath.split('/').slice(0, -1);
  const relParts = relative.split('/');
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') baseParts.pop();
    else baseParts.push(part);
  }
  return baseParts.join('/');
}

/**
 * Lightweight, zero-glitch browser EPUB unpacker for metadata + calm in-app chapter reading.
 */
export async function parseEpubFile(source: File | Blob, fallbackName = 'Untitled Book'): Promise<ParsedEpub> {
  const zip = await JSZip.loadAsync(source);
  const parser = new DOMParser();

  // Locate OPF rootfile
  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  if (!containerXml) {
    throw new Error('This file does not appear to be a valid EPUB (missing container.xml).');
  }
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfile = containerDoc.querySelector('rootfile');
  const opfPath = rootfile?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Could not locate OPF package inside this EPUB.');
  }

  const opfXml = await zip.file(opfPath)?.async('string');
  if (!opfXml) {
    throw new Error('EPUB package file could not be read.');
  }
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const title =
    opfDoc.querySelector('metadata > title, dc\\:title, title')?.textContent?.trim() ||
    fallbackName.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim();
  const author =
    opfDoc.querySelector('metadata > creator, dc\\:creator, creator')?.textContent?.trim() ||
    'Unknown Author';

  const manifestMap = new Map<string, string>();
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifestMap.set(id, resolveRelativePath(opfPath, decodeURIComponent(href)));
  });

  const spineIds: string[] = [];
  opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref');
    if (idref) spineIds.push(idref);
  });

  const chapters: EpubChapter[] = [];
  for (let i = 0; i < spineIds.length; i++) {
    const path = manifestMap.get(spineIds[i]);
    if (!path) continue;
    const xhtml = await zip.file(path)?.async('string');
    if (!xhtml) continue;

    const doc = parser.parseFromString(xhtml, 'text/html');
    const heading =
      doc.querySelector('h1, h2, h3, title')?.textContent?.trim() || `Section ${chapters.length + 1}`;
    const blocks = Array.from(doc.querySelectorAll('p, blockquote, h1, h2, h3, li'))
      .map((el) => cleanHighlightText(el.textContent ?? ''))
      .filter((t) => t.length > 0);

    if (blocks.length === 0) {
      const bodyText = cleanHighlightText(doc.body?.textContent ?? '');
      if (bodyText.length > 0) blocks.push(bodyText);
    }

    if (blocks.length > 0) {
      chapters.push({
        index: chapters.length,
        title: heading.slice(0, 80),
        paragraphs: blocks,
      });
    }
  }

  return { title, author, chapters };
}
