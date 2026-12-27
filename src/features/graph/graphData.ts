import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import { stripInlineMarkers } from '../../components/FormattedQuote';
import type { Book, Card, TabletopBoard, Theme } from '../../db/schema';
import { authorName, bridgedPairs, sourceLine, visibleCards } from '../../lib/vault';

export type NodeKind = 'theme' | 'book' | 'author' | 'quote' | 'waiting';

export interface GraphNode extends SimulationNodeDatum {
  id: string;
  kind: NodeKind;
  /** The theme, book or card id, or the author's name. */
  ref: string;
  label: string;
  source?: string;
  r: number;
}

export interface GraphLink extends SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  /** The reader's own words joining two cards on a Tabletop. */
  note?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
  near: Map<string, Set<string>>;
}

export const endId = (end: string | GraphNode) => (typeof end === 'string' ? end : end.id);

export function buildGraph(
  cards: Card[],
  books: Book[],
  themes: Theme[],
  boards: TabletopBoard[],
): GraphData {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const has = new Set<string>();
  const add = (kind: NodeKind, ref: string, label: string, r: number, source?: string) => {
    const id = `${kind === 'waiting' ? 'quote' : kind}:${ref}`;
    if (!has.has(id)) {
      has.add(id);
      nodes.push({ id, kind, ref, label, r, source });
    }
    return id;
  };

  const visible = visibleCards(cards, books);
  for (const t of themes) add('theme', t.id, t.name, 9);
  for (const b of books) {
    if (!visible.some((c) => c.bookId === b.id)) continue;
    const book = add('book', b.id, b.title, 8);
    const author = authorName(b.author);
    if (author) links.push({ source: book, target: add('author', b.author, author, 7) });
  }
  for (const c of visible) {
    const kept = c.status === 'kept';
    const id = add(kept ? 'quote' : 'waiting', c.id, stripInlineMarkers(c.text), kept ? 5 : 2.6, sourceLine(c));
    if (has.has(`book:${c.bookId}`)) links.push({ source: `book:${c.bookId}`, target: id });
    for (const t of c.themes) if (has.has(`theme:${t}`)) links.push({ source: `theme:${t}`, target: id });
  }
  for (const pair of bridgedPairs(boards)) {
    const source = `quote:${pair.from}`;
    const target = `quote:${pair.to}`;
    if (has.has(source) && has.has(target)) links.push({ source, target, note: pair.note });
  }

  const near = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]));
  const kinds = new Map(nodes.map((n) => [n.id, n.kind]));
  const filedLinks = new Map<string, number>();
  for (const l of links) {
    const a = endId(l.source);
    const b = endId(l.target);
    near.get(a)?.add(b);
    near.get(b)?.add(a);
    if (kinds.get(b) !== 'waiting') filedLinks.set(a, (filedLinks.get(a) ?? 0) + 1);
  }
  for (const n of nodes) {
    const degree = filedLinks.get(n.id) ?? 0;
    if (n.kind === 'theme') n.r = 9 + Math.min(11, degree * 1.6);
    if (n.kind === 'book') n.r = 8 + Math.min(9, degree * 0.5);
  }
  return { nodes, links, near };
}

/** What touches a node, and for anything but a quote, what its quotes touch in turn. */
export function neighbourhood(id: string, data: GraphData): Set<string> {
  const keep = new Set([id]);
  const isQuote = (n: string) => n.startsWith('quote:');
  for (const a of data.near.get(id) ?? []) {
    keep.add(a);
    if (!isQuote(id) && isQuote(a)) for (const b of data.near.get(a) ?? []) keep.add(b);
  }
  return keep;
}
