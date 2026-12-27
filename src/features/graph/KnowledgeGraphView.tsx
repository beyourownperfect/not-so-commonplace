import { drag as d3drag } from 'd3-drag';
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
} from 'd3-force';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bookArt, themeArt } from '../../art/covers';
import { Cover } from '../../components/Cover';
import { count } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';
import {
  buildGraph,
  endId,
  neighbourhood,
  type GraphData,
  type GraphLink,
  type GraphNode,
  type NodeKind,
} from './graphData';

const GROUND = '#0D2524';
const COLOR: Record<NodeKind, string> = {
  theme: '#FF8A6B',
  book: '#F9D77E',
  author: '#8CCBBE',
  quote: '#FFFFFF',
  waiting: '#7FA39E',
};
const KIND_NAME: Record<NodeKind, string> = {
  theme: 'Themes',
  book: 'Books',
  author: 'Authors',
  quote: 'Sorted quotes',
  waiting: 'Waiting quotes',
};
const KINDS = Object.keys(KIND_NAME) as NodeKind[];
const LAYOUT_KEY = 'commonplace_graph_v1';

interface SavedLayout {
  at: Record<string, [number, number]>;
  view: { k: number; x: number; y: number; w?: number } | null;
}

function readLayout(): SavedLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) return JSON.parse(raw) as SavedLayout;
  } catch {
    // Unreadable or blocked: lay the graph out afresh
  }
  return { at: {}, view: null };
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = (n: GraphNode) => n.kind === 'quote' || n.kind === 'waiting';

/**
 * Owns the canvas, the forces and the pointer. React only hands it data and settings, so
 * nothing re-renders while the graph moves.
 */
class GraphStage {
  hover: string | null = null;
  selected: string | null = null;
  lit: Set<string> | null = null;
  private nodes: GraphNode[] = [];
  private links: GraphLink[] = [];
  private near: GraphData['near'] = new Map();
  private view: ZoomTransform = zoomIdentity;
  private saved = readLayout();
  private sim: Simulation<GraphNode, GraphLink>;
  private zoomer: ZoomBehavior<HTMLCanvasElement, unknown>;
  private resize: ResizeObserver;
  private frame = 0;
  private placed = false;
  private touched = false;

  constructor(
    private canvas: HTMLCanvasElement,
    onSelect: (id: string | null) => void,
  ) {
    this.sim = forceSimulation<GraphNode, GraphLink>()
      .stop()
      .on('tick', () => this.draw())
      .on('end', () => this.save());

    this.zoomer = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.15, 6])
      .on('zoom', (e) => {
        this.view = e.transform;
        if (e.sourceEvent) this.touched = true;
        this.draw();
      })
      .on('end', () => this.save());

    const at = (e: { clientX: number; clientY: number }) => {
      const box = canvas.getBoundingClientRect();
      return this.hit(e.clientX - box.left, e.clientY - box.top);
    };
    const s = select(canvas);
    s.call(
      d3drag<HTMLCanvasElement, unknown, GraphNode | undefined>()
        .container(canvas)
        .subject((e) => {
          const n = this.hit(e.x, e.y);
          // The drag works in screen pixels, so give it the node's place on screen
          return n && { ...n, x: this.view.applyX(n.x ?? 0), y: this.view.applyY(n.y ?? 0) };
        })
        .on('drag', (e) => {
          const n = this.nodes.find((x) => x.id === e.subject.id);
          if (!n) return;
          n.fx = n.x = this.view.invertX(e.x);
          n.fy = n.y = this.view.invertY(e.y);
          this.touched = true;
          if (calm()) this.draw();
          else this.sim.alphaTarget(0.25).restart();
        })
        .on('end', (e) => {
          const n = this.nodes.find((x) => x.id === e.subject.id);
          if (n) n.fx = n.fy = null;
          this.sim.alphaTarget(0);
          this.save();
        }),
    )
      .call(this.zoomer)
      .on('dblclick.zoom', null)
      .on('click', (e: MouseEvent) => onSelect(at(e)?.id ?? null))
      .on('pointermove', (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        const id = at(e)?.id ?? null;
        if (id === this.hover) return;
        this.hover = id;
        canvas.style.cursor = id ? 'pointer' : 'grab';
        this.draw();
      })
      .on('pointerleave', () => {
        this.hover = null;
        this.draw();
      });

    this.resize = new ResizeObserver(() => {
      if (this.placed && !this.touched) this.fit();
      else this.draw();
    });
    this.resize.observe(canvas);
  }

  setData(data: GraphData, keep: (n: GraphNode) => boolean, spread: number): void {
    const before = new Map(this.nodes.map((n) => [n.id, n]));
    this.near = data.near;
    this.nodes = data.nodes.filter(keep).map((n, i) => {
      const old = before.get(n.id);
      const stored = this.saved.at[n.id];
      const turn = i * 2.399;
      const far = 16 * Math.sqrt(i + 1);
      return {
        ...n,
        x: old?.x ?? stored?.[0] ?? Math.cos(turn) * far,
        y: old?.y ?? stored?.[1] ?? Math.sin(turn) * far,
      };
    });
    const here = new Set(this.nodes.map((n) => n.id));
    this.links = data.links
      .filter((l) => here.has(endId(l.source)) && here.has(endId(l.target)))
      .map((l) => ({ ...l, source: endId(l.source), target: endId(l.target) }));

    const known = this.nodes.filter((n) => before.has(n.id) || this.saved.at[n.id]).length;
    const settled = this.nodes.length > 0 && known === this.nodes.length;
    this.sim
      .nodes(this.nodes)
      .force(
        'link',
        forceLink<GraphNode, GraphLink>(this.links)
          .id((n) => n.id)
          .distance((l) => ((l.target as GraphNode).kind === 'waiting' ? spread * 1.1 : spread * 0.75))
          .strength((l) => ((l.target as GraphNode).kind === 'waiting' ? 0.05 : 0.28)),
      )
      .force(
        'charge',
        forceManyBody<GraphNode>()
          .strength((n) => (n.kind === 'waiting' ? -12 : small(n) ? -spread : -spread * 3.2))
          .distanceMax(520),
      )
      .force('collide', forceCollide<GraphNode>((n) => (small(n) ? n.r + 3 : n.r + 24)))
      .force('x', forceX(0).strength(0.045))
      .force('y', forceY(0).strength(0.07));

    // Settle before the first paint; a layout this device already knows is left where it was
    const first = !this.placed;
    if (!settled || !first) {
      this.sim.alpha(first ? 1 : 0.7);
      this.sim.tick(this.nodes.length > 150 ? 140 : 260);
    }
    this.sim.alpha(0).stop();
    this.placed = true;
    // A view kept from a wider or narrower window would open on empty space
    const sameWidth = Math.abs((this.saved.view?.w ?? 0) - this.canvas.clientWidth) < 60;
    if (first && settled && this.saved.view && sameWidth) {
      const { k, x, y } = this.saved.view;
      this.touched = true;
      this.setView(zoomIdentity.translate(x, y).scale(k));
    } else {
      this.touched = false;
      this.fit();
    }
    this.save();
  }

  fit(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || this.nodes.length === 0) return this.draw();
    const xs = this.nodes.map((n) => n.x ?? 0);
    const ys = this.nodes.map((n) => n.y ?? 0);
    const x0 = Math.min(...xs) - 60;
    const x1 = Math.max(...xs) + 60;
    const y0 = Math.min(...ys) - 34;
    const y1 = Math.max(...ys) + 50;
    const k = Math.min(2, w / (x1 - x0), h / (y1 - y0));
    this.setView(
      zoomIdentity.translate(w / 2 - (k * (x0 + x1)) / 2, h / 2 - (k * (y0 + y1)) / 2).scale(k),
    );
  }

  zoomBy(factor: number): void {
    this.touched = true;
    select(this.canvas).call(this.zoomer.scaleBy, factor);
  }

  /** Brings a dot chosen by name into sight. */
  reveal(id: string): void {
    const n = this.nodes.find((x) => x.id === id);
    if (!n) return;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const x = this.view.applyX(n.x ?? 0);
    const y = this.view.applyY(n.y ?? 0);
    if (x > 40 && x < w - 40 && y > 40 && y < h - 60) return this.draw();
    select(this.canvas).call(this.zoomer.translateTo, n.x ?? 0, n.y ?? 0);
  }

  private setView(t: ZoomTransform): void {
    select(this.canvas).call(this.zoomer.transform, t);
  }

  private hit(px: number, py: number): GraphNode | undefined {
    const x = this.view.invertX(px);
    const y = this.view.invertY(py);
    let best: GraphNode | undefined;
    let gap = 12 / this.view.k;
    for (const n of this.nodes) {
      const d = Math.hypot((n.x ?? 0) - x, (n.y ?? 0) - y) - n.r;
      if (d < gap) {
        gap = d;
        best = n;
      }
    }
    return best;
  }

  private save(): void {
    if (!this.placed) return;
    for (const n of this.nodes) this.saved.at[n.id] = [Math.round(n.x ?? 0), Math.round(n.y ?? 0)];
    this.saved.view = this.touched
      ? { k: this.view.k, x: this.view.x, y: this.view.y, w: this.canvas.clientWidth }
      : null;
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(this.saved));
    } catch {
      // Storage full or blocked: the layout lasts as long as the page
    }
  }

  draw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.paint();
    });
  }

  private paint(): void {
    const { canvas, view } = this;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const g = canvas.getContext('2d');
    if (!g || !w) return;
    const focus = this.hover ?? this.selected;
    const lit =
      this.lit ?? (this.hover ? new Set([this.hover, ...(this.near.get(this.hover) ?? [])]) : null);
    const px = 1 / view.k;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.translate(view.x, view.y);
    g.scale(view.k, view.k);

    for (const l of this.links) {
      const a = l.source as GraphNode;
      const b = l.target as GraphNode;
      const hot = !this.lit && (a.id === focus || b.id === focus);
      g.strokeStyle = l.note ? COLOR.book : hot ? COLOR.theme : '#5F8783';
      g.globalAlpha = hot || (l.note && !lit) ? 1 : lit ? 0.22 : b.kind === 'waiting' ? 0.3 : 0.65;
      g.lineWidth = (l.note ? 3 : hot ? 2 : 1) * px;
      g.beginPath();
      g.moveTo(a.x ?? 0, a.y ?? 0);
      g.lineTo(b.x ?? 0, b.y ?? 0);
      g.stroke();
    }
    for (const n of this.nodes) {
      g.globalAlpha = lit && !lit.has(n.id) ? 0.25 : 1;
      g.fillStyle = COLOR[n.kind];
      g.beginPath();
      g.arc(n.x ?? 0, n.y ?? 0, n.r, 0, Math.PI * 2);
      g.fill();
      if (n.id === focus) {
        g.lineWidth = 2.5 * px;
        g.strokeStyle = '#FFFFFF';
        g.beginPath();
        g.arc(n.x ?? 0, n.y ?? 0, n.r + 4 * px, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.lineJoin = 'round';
    g.strokeStyle = GROUND;
    for (const n of this.nodes) {
      const on = !lit || lit.has(n.id);
      if (small(n) && n.id !== focus && !(n.kind === 'quote' && view.k > 2.2)) continue;
      // Book and author names crowd a small, zoomed-out graph
      if ((n.kind === 'author' || n.kind === 'book') && view.k < 0.55 && n.id !== focus) continue;
      const limit = small(n) ? 36 : 28;
      const label = n.label.length > limit ? `${n.label.slice(0, limit - 2)}…` : n.label;
      g.globalAlpha = on ? 1 : 0.3;
      g.font = `${n.kind === 'theme' ? 600 : 400} ${(n.kind === 'theme' ? 16 : 14) * px}px 'Instrument Sans', system-ui, sans-serif`;
      g.lineWidth = 4 * px;
      const y = (n.y ?? 0) + n.r + 5 * px;
      g.strokeText(label, n.x ?? 0, y);
      g.fillStyle = '#FFFFFF';
      g.fillText(label, n.x ?? 0, y);
    }
    g.globalAlpha = 1;
  }

  destroy(): void {
    this.save();
    this.sim.stop();
    this.resize.disconnect();
    cancelAnimationFrame(this.frame);
    select(this.canvas).on('.zoom', null).on('.drag', null);
  }
}

export function KnowledgeGraphView() {
  const cards = useAppStore((s) => s.cards);
  const books = useAppStore((s) => s.books);
  const themes = useAppStore((s) => s.themes);
  const boards = useAppStore((s) => s.boards);
  const startTheme = useAppStore((s) => s.selectedThemeFilter);

  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<GraphStage | null>(null);
  const [show, setShow] = useState<Record<NodeKind, boolean>>({
    theme: true,
    book: true,
    author: true,
    quote: true,
    waiting: false,
  });
  const [spread, setSpread] = useState(100);
  const [local, setLocal] = useState(false);
  const [selected, setSelected] = useState<string | null>(startTheme ? `theme:${startTheme}` : null);
  const [find, setFind] = useState('');

  const data = useMemo(() => buildGraph(cards, books, themes, boards), [cards, books, themes, boards]);
  const byId = useMemo(() => new Map(data.nodes.map((n) => [n.id, n])), [data]);
  const node = selected ? byId.get(selected) : undefined;

  const q = find.trim().toLowerCase();
  const matches = useMemo(
    () =>
      q
        ? data.nodes.filter((n) => show[n.kind] && `${n.label} ${n.source ?? ''}`.toLowerCase().includes(q))
        : [],
    [data, q, show],
  );

  useEffect(() => {
    if (!canvas.current) return;
    const s = new GraphStage(canvas.current, (id) => {
      setSelected(id);
      setFind('');
    });
    stage.current = s;
    void document.fonts?.ready.then(() => s.draw());
    return () => {
      s.destroy();
      stage.current = null;
    };
  }, []);

  const center = local ? node?.id ?? null : null;
  useEffect(() => {
    const keep = center ? neighbourhood(center, data) : null;
    stage.current?.setData(data, (n) => show[n.kind] && (!keep || keep.has(n.id)), spread);
  }, [data, show, spread, center]);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.selected = selected;
    s.lit = q ? new Set(matches.map((n) => n.id)) : null;
    s.draw();
  }, [selected, q, matches]);

  const choose = (id: string) => {
    setSelected(id);
    setFind('');
    stage.current?.reveal(id);
  };

  const round = 'h-12 rounded-full bg-white font-semibold text-pine';
  const check = 'flex min-h-[44px] cursor-pointer items-center gap-2.5 text-base';

  return (
    <div className="flex flex-col bg-pine text-white lg:min-h-[calc(100vh-85px)] lg:flex-row lg:items-stretch">
      <aside aria-label="Graph settings" className="flex flex-col gap-3 px-5 pb-4 pt-4 sm:px-8 lg:w-[270px] lg:shrink-0 lg:px-7">
        <h1 className="font-hand text-[29px] leading-tight">Graph</h1>
        <label className="text-base font-semibold">
          Find
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && matches[0] && choose(matches[0].id)}
            placeholder="A theme, book or word"
            className="mt-1.5 block min-h-[46px] w-full bg-white px-3 text-[17px] font-normal text-pine placeholder:text-[#4a6361]"
          />
        </label>
        {q && (
          <ul className="flex max-h-[220px] flex-col overflow-y-auto">
            {matches.slice(0, 12).map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => choose(n.id)} className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-base">
                  <Dot kind={n.kind} />
                  <span className="line-clamp-2">{n.label}</span>
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="text-base">Nothing here matches that.</li>}
          </ul>
        )}
        <details open={typeof window !== 'undefined' && window.innerWidth >= 1024}>
          <summary className="flex min-h-[44px] cursor-pointer items-center text-base font-semibold lg:hidden">
            What to show
          </summary>
          <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-1">
            {KINDS.map((k) => (
              <label key={k} className={check}>
                <input
                  type="checkbox"
                  checked={show[k]}
                  onChange={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
                  className="h-5 w-5 accent-[#F9D77E]"
                />
                <Dot kind={k} />
                {KIND_NAME[k]}, {data.nodes.filter((n) => n.kind === k).length}
              </label>
            ))}
            <label className="mt-2 text-base font-semibold">
              Spread
              <input
                type="range"
                min={40}
                max={220}
                value={spread}
                onChange={(e) => setSpread(Number(e.target.value))}
                className="block min-h-[44px] w-full accent-[#F9D77E]"
              />
            </label>
            <label className={`${check} ${node ? '' : 'opacity-60'}`}>
              <input
                type="checkbox"
                checked={local}
                disabled={!node}
                onChange={(e) => setLocal(e.target.checked)}
                className="h-5 w-5 accent-[#F9D77E]"
              />
              Only what touches my selection
            </label>
          </div>
        </details>
      </aside>

      <div className="relative h-[62vh] min-h-[380px] min-w-0 overflow-hidden lg:h-auto lg:flex-1" style={{ background: GROUND }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label="Graph of themes, books, authors and quotes. Use Find to choose an item by keyboard."
          className="absolute inset-0 block h-full w-full cursor-grab touch-none"
        />
        <div className="absolute bottom-4 right-4 flex gap-2">
          <button type="button" aria-label="Zoom out" onClick={() => stage.current?.zoomBy(1 / 1.3)} className={`${round} w-12 text-2xl leading-none`}>
            −
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => stage.current?.zoomBy(1.3)} className={`${round} w-12 text-2xl leading-none`}>
            +
          </button>
          <button type="button" onClick={() => stage.current?.fit()} className={`${round} px-5 text-base`}>
            Fit
          </button>
        </div>
      </div>

      <aside
        aria-label="Selected"
        className="on-color flex flex-col gap-4 bg-white px-5 py-6 sm:px-8 lg:max-h-[calc(100vh-85px)] lg:w-[330px] lg:shrink-0 lg:overflow-y-auto lg:px-7"
      >
        <Selection node={node} data={data} byId={byId} onChoose={choose} />
      </aside>
    </div>
  );
}

function Dot({ kind }: { kind: NodeKind }) {
  return (
    <span
      aria-hidden="true"
      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-pine"
      style={{ background: COLOR[kind] }}
    />
  );
}

function Selection({
  node,
  data,
  byId,
  onChoose,
}: {
  node: GraphNode | undefined;
  data: GraphData;
  byId: Map<string, GraphNode>;
  onChoose: (id: string) => void;
}) {
  const go = useAppStore((s) => s.go);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const reflection = useAppStore((s) =>
    node && small(node) ? s.cards.find((c) => c.id === node.ref)?.reflection : undefined,
  );

  if (!node) {
    return (
      <>
        <h2 className="font-hand text-[27px] leading-tight">Pick a dot</h2>
        <p className="text-base leading-normal">
          Its quotes, book and themes appear here. Drag a dot to move it, scroll or pinch to zoom,
          and drag the background to pan.
        </p>
        <p className="flex items-center gap-2.5 text-base leading-normal">
          <span aria-hidden="true" className="h-1 w-8 shrink-0 bg-[#d9a520]" />A thick yellow line
          joins two quotes you connected on the Tabletop.
        </p>
      </>
    );
  }

  const near = [...(data.near.get(node.id) ?? [])].flatMap((id) => byId.get(id) ?? []);
  const quotes = near.filter((n) => n.kind === 'quote');
  const others = near.filter((n) => !small(n));
  const waiting = near.filter((n) => n.kind === 'waiting').length;
  const bridges = data.links.filter(
    (l) => l.note && (endId(l.source) === node.id || endId(l.target) === node.id),
  );
  const bridged = new Set(bridges.flatMap((l) => [endId(l.source), endId(l.target)]));

  return (
    <>
      {(node.kind === 'theme' || node.kind === 'book') && (
        <div className="w-[130px] lg:w-[180px]">
          <Cover art={node.kind === 'theme' ? themeArt(node.label) : bookArt(node.label)} />
        </div>
      )}
      <div className="flex flex-col gap-1.5" aria-live="polite">
        <h2
          className={`font-hand [overflow-wrap:anywhere] ${
            small(node) ? 'text-[20px] leading-[1.4]' : 'text-[27px] leading-tight'
          }`}
        >
          {node.label}
        </h2>
        <p className="text-base">
          {small(node)
            ? node.source
            : node.kind === 'author'
              ? 'Author'
              : `${node.kind === 'theme' ? 'Theme' : 'Book'}, ${count(quotes.length, 'sorted quote')}${
                  waiting ? `, ${waiting} waiting` : ''
                }`}
        </p>
      </div>
      {reflection && <p className="bg-blush px-4 py-3 text-[17px] leading-normal">{reflection}</p>}
      {node.kind === 'theme' && (
        <button type="button" onClick={() => go('themes', { theme: node.ref })} className="btn-red self-start">
          Open the cover
        </button>
      )}
      {node.kind === 'book' && (
        <button type="button" onClick={() => go('library', { book: node.ref })} className="btn-red self-start">
          Open the book
        </button>
      )}
      {node.kind === 'author' && (
        <button type="button" onClick={() => go('library', { author: node.ref })} className="btn-red self-start">
          All quotes by this author
        </button>
      )}
      {small(node) && (
        <button type="button" onClick={() => openBacktrack(node.ref)} className="btn-red self-start">
          Open the quote
        </button>
      )}

      {bridges.map((l) => {
        const other = byId.get(endId(l.source) === node.id ? endId(l.target) : endId(l.source));
        return (
          other && (
            <button
              key={`${endId(l.source)}-${endId(l.target)}`}
              type="button"
              onClick={() => onChoose(other.id)}
              className="flex flex-col gap-1.5 border-l-4 border-[#d9a520] pl-3 text-left"
            >
              <span className="text-[17px] font-semibold">{l.note}</span>
              <span className="line-clamp-3 font-hand text-[16px] leading-[1.4]">{other.label}</span>
            </button>
          )
        );
      })}

      {others.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {others.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onChoose(n.id)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-pine px-3.5 text-left text-[15px] font-semibold"
            >
              <Dot kind={n.kind} />
              {n.label}
            </button>
          ))}
        </div>
      )}
      {quotes
        .filter((n) => !bridged.has(n.id))
        .slice(0, 40)
        .map((n) => (
          <button key={n.id} type="button" onClick={() => onChoose(n.id)} className="flex flex-col gap-1 text-left">
            <span className="line-clamp-4 font-hand text-[17px] leading-[1.4]">{n.label}</span>
            <span className="text-[15px]">{n.source}</span>
          </button>
        ))}
    </>
  );
}
