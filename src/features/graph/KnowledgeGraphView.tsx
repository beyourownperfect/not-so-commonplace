import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { STOCK_COLOR_META } from '../../db/schema';
import { useAppStore } from '../../store/useAppStore';

type NodeKind = 'theme' | 'book' | 'author' | 'card';

interface GraphNode extends SimulationNodeDatum {
  id: string;
  label: string;
  kind: NodeKind;
  color: string;
  radius: number;
  refId: string;
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
}

const WIDTH = 880;
const HEIGHT = 540;

export function KnowledgeGraphView() {
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const books = useAppStore((s) => s.books);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const settings = useAppStore((s) => s.settings);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCards, setShowCards] = useState(true);
  const [layout, setLayout] = useState<{ nodes: GraphNode[]; links: GraphLink[] }>({
    nodes: [],
    links: [],
  });

  const isDark = settings.themeMode === 'dark';

  const rawGraph = useMemo(() => {
    const hiddenBookIds = new Set(books.filter((b) => b.hidden).map((b) => b.id));
    const kept = cards.filter((c) => c.status === 'kept' && !hiddenBookIds.has(c.bookId));
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const nodeIds = new Set<string>();

    const addNode = (n: GraphNode) => {
      if (!nodeIds.has(n.id)) {
        nodeIds.add(n.id);
        nodes.push(n);
      }
    };

    for (const t of themes) {
      addNode({
        id: `t:${t.id}`,
        label: t.name,
        kind: 'theme',
        color: isDark ? STOCK_COLOR_META[t.stockColor].darkSwatch : '#9e5a42',
        radius: 18,
        refId: t.id,
      });
    }

    const authorSet = new Set<string>();
    for (const b of books) {
      const bookCards = kept.filter((c) => c.bookId === b.id);
      if (bookCards.length === 0) continue;
      addNode({
        id: `b:${b.id}`,
        label: b.title.length > 26 ? `${b.title.slice(0, 24)}…` : b.title,
        kind: 'book',
        color: isDark ? '#5a738a' : '#52708a',
        radius: 13,
        refId: b.id,
      });

      const aId = `a:${b.author}`;
      if (!authorSet.has(b.author)) {
        authorSet.add(b.author);
        addNode({
          id: aId,
          label: b.author,
          kind: 'author',
          color: isDark ? '#708467' : '#5c7856',
          radius: 11,
          refId: b.author,
        });
      }
      links.push({ source: aId, target: `b:${b.id}` });

      // Direct Book -> Theme connections so graph stays rich even if card nodes are hidden
      const bookThemes = new Set<string>();
      for (const c of bookCards) {
        c.themes.forEach((tid) => bookThemes.add(tid));
      }
      if (!showCards) {
        for (const tid of bookThemes) {
          if (nodeIds.has(`t:${tid}`)) links.push({ source: `b:${b.id}`, target: `t:${tid}` });
        }
      }
    }

    if (showCards) {
      for (const c of kept) {
        const cid = `c:${c.id}`;
        addNode({
          id: cid,
          label: c.text.length > 36 ? `${c.text.slice(0, 34)}…` : c.text,
          kind: 'card',
          color: isDark
            ? STOCK_COLOR_META[c.stockColor].darkSwatch
            : STOCK_COLOR_META[c.stockColor].swatch,
          radius: c.favorite ? 8 : 6,
          refId: c.id,
        });
        if (nodeIds.has(`b:${c.bookId}`)) links.push({ source: `b:${c.bookId}`, target: cid });
        for (const tid of c.themes) {
          if (nodeIds.has(`t:${tid}`)) links.push({ source: cid, target: `t:${tid}` });
        }
      }
    }

    return { nodes, links };
  }, [cards, themes, books, showCards, isDark]);

  useEffect(() => {
    const simNodes: GraphNode[] = rawGraph.nodes.map((n) => ({ ...n }));
    const simLinks: GraphLink[] = rawGraph.links.map((l) => ({ ...l }));

    const sim = forceSimulation(simNodes)
      .force('link', forceLink<GraphNode, GraphLink>(simLinks).id((d) => d.id).distance((l) => {
        const s = (l.source as GraphNode).kind;
        return s === 'theme' ? 110 : 80;
      }))
      .force('charge', forceManyBody().strength(showCards ? -210 : -320))
      .force('center', forceCenter(WIDTH / 2, HEIGHT / 2))
      .force('collide', forceCollide<GraphNode>().radius((d) => d.radius + 26))
      .stop();

    for (let i = 0; i < 160; i++) sim.tick();

    setLayout({ nodes: simNodes, links: simLinks });
  }, [rawGraph, showCards]);

  const focusId = hoveredId ?? selectedId;
  const connected = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const l of layout.links) {
      const s = typeof l.source === 'string' ? l.source : l.source.id;
      const t = typeof l.target === 'string' ? l.target : l.target.id;
      if (s === focusId) set.add(t);
      if (t === focusId) set.add(s);
    }
    return set;
  }, [focusId, layout.links]);

  const activeNode = layout.nodes.find((n) => n.id === focusId) ?? null;

  return (
    <section className="space-y-5 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">Knowledge Constellation</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            A calm map of how your themes, books, authors, and cards connect — without Obsidian bloat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            audioEngine.play('plop');
            setShowCards((v) => !v);
          }}
          className="rounded-full border border-border bg-card px-4 py-1.5 font-sans text-xs text-ink-soft hover:border-accent/50 hover:text-ink"
        >
          {showCards ? 'Hide individual cards' : 'Show individual cards'}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-[460px] w-full select-none sm:h-[540px]"
        >
          {/* Links */}
          <g>
            {layout.links.map((l, idx) => {
              const s = l.source as GraphNode;
              const t = l.target as GraphNode;
              const dimmed =
                connected !== null && (!connected.has(s.id) || !connected.has(t.id));
              return (
                <line
                  key={idx}
                  x1={s.x ?? 0}
                  y1={s.y ?? 0}
                  x2={t.x ?? 0}
                  y2={t.y ?? 0}
                  stroke={isDark ? 'rgba(235,220,195,0.22)' : 'rgba(105,89,71,0.2)'}
                  strokeWidth={dimmed ? 0.6 : 1.2}
                  opacity={dimmed ? 0.18 : 0.85}
                />
              );
            })}
          </g>

          {/* Nodes */}
          <g>
            {layout.nodes.map((n) => {
              const dimmed = connected !== null && !connected.has(n.id);
              const isFocused = n.id === focusId;
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x ?? 0}, ${n.y ?? 0})`}
                  opacity={dimmed ? 0.18 : 1}
                  className="cursor-pointer transition-opacity duration-200"
                  onMouseEnter={() => setHoveredId(n.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => {
                    audioEngine.play('plop');
                    setSelectedId((prev) => (prev === n.id ? null : n.id));
                    if (n.kind === 'card') openBacktrack(n.refId);
                  }}
                >
                  <circle
                    r={isFocused ? n.radius + 3 : n.radius}
                    fill={n.color}
                    stroke={isDark ? '#ede4d4' : '#2b2620'}
                    strokeOpacity={isFocused ? 0.7 : 0.25}
                    strokeWidth={isFocused ? 2 : 1}
                  />
                  {(n.kind !== 'card' || isFocused) && (
                    <text
                      y={n.radius + 14}
                      textAnchor="middle"
                      fill={isDark ? '#ede4d4' : '#2b2620'}
                      fontFamily={n.kind === 'theme' ? '"Patrick Hand", cursive' : '"EB Garamond", serif'}
                      fontSize={n.kind === 'theme' ? 16 : 12.5}
                    >
                      {n.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Gentle legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-paper/60 px-5 py-3 font-sans text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#9e5a42]" /> Theme
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#52708a]" /> Book
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5c7856]" /> Author
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full border border-ink/30 bg-[#e6cb91]" /> Card (click to open)
            </span>
          </div>
          {activeNode && (
            <span className="font-note text-[15px] text-ink-soft">
              {activeNode.label}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
