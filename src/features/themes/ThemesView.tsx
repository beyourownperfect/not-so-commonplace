import { Plus, Search, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { audioEngine } from '../../audio/engine';
import { IndexCard } from '../../components/IndexCard';
import {
  CARD_KIND_META,
  STOCK_COLOR_META,
  type CardKind,
  type CardStockColor,
} from '../../db/schema';
import { useAppStore } from '../../store/useAppStore';

export function ThemesView() {
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const selectedThemeId = useAppStore((s) => s.selectedThemeFilter);
  const setThemeFilter = useAppStore((s) => s.setThemeFilter);
  const addTheme = useAppStore((s) => s.addTheme);
  const openBacktrack = useAppStore((s) => s.openBacktrack);
  const moveToTrash = useAppStore((s) => s.moveToTrash);
  const settings = useAppStore((s) => s.settings);

  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [kindFilter, setKindFilter] = useState<CardKind | 'all'>('all');
  const [addingTheme, setAddingTheme] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<CardStockColor>('sage');

  const keptCards = useMemo(() => cards.filter((c) => c.status === 'kept'), [cards]);

  const themeStats = useMemo(() => {
    const map = new Map<string, { count: number; colors: CardStockColor[] }>();
    for (const c of keptCards) {
      for (const tid of c.themes) {
        const entry = map.get(tid) ?? { count: 0, colors: [] };
        entry.count += 1;
        entry.colors.push(c.stockColor);
        map.set(tid, entry);
      }
    }
    return map;
  }, [keptCards]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return keptCards.filter((c) => {
      if (selectedThemeId && !c.themes.includes(selectedThemeId)) return false;
      if (onlyFavorites && !c.favorite) return false;
      if (kindFilter !== 'all' && c.kind !== kindFilter) return false;
      if (q) {
        const hay = `${c.text} ${c.author} ${c.bookTitle} ${c.reflection}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [keptCards, selectedThemeId, onlyFavorites, kindFilter, query]);

  const handleCreateTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await addTheme(newName, newColor);
    setNewName('');
    setAddingTheme(false);
  };

  return (
    <section className="space-y-8 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">Theme Boxes</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            Color-coded stacks inspired by Robert Greene. Tiny dots reveal how diverse each theme is.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddingTheme((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 font-sans text-xs text-ink-soft transition-colors hover:border-accent/50 hover:text-accent"
        >
          <Plus className="h-3.5 w-3.5" /> New Theme Box
        </button>
      </div>

      {addingTheme && (
        <form
          onSubmit={(e) => void handleCreateTheme(e)}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Theme name (e.g., Solitude, Craft, Patience…)"
            className="min-w-[200px] flex-1 rounded-xl border border-border bg-paper px-3.5 py-2 font-note text-lg text-ink focus:border-accent focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            {(Object.keys(STOCK_COLOR_META) as CardStockColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                style={{ backgroundColor: STOCK_COLOR_META[c].swatch }}
                className={`h-5 w-5 rounded-full border ${
                  newColor === c ? 'scale-125 border-ink ring-2 ring-accent/30' : 'border-border'
                }`}
              />
            ))}
          </div>
          <button
            type="submit"
            className="rounded-full bg-accent px-4 py-2 font-sans text-xs font-medium text-paper"
          >
            Add Box
          </button>
        </form>
      )}

      {/* Index card box grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {themes.map((t) => {
          const stat = themeStats.get(t.id) ?? { count: 0, colors: [] };
          const active = selectedThemeId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audioEngine.play('plop');
                setThemeFilter(active ? null : t.id);
              }}
              className={`group rounded-xl border p-3.5 text-left transition-all stock-${t.stockColor} ${
                active
                  ? 'border-accent ring-2 ring-accent/25 shadow-card-hover -translate-y-0.5'
                  : 'border-border shadow-stack hover:-translate-y-0.5 hover:border-accent/40'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-hand text-[24px] leading-tight text-ink">
                  {t.name}
                </span>
                <span className="font-sans text-[11px] text-ink-muted">{stat.count}</span>
              </div>
              {/* Robert Greene color-mix spectrum dots */}
              <div className="mt-2.5 flex min-h-[10px] items-center gap-1">
                {stat.colors.slice(0, 7).map((col, idx) => (
                  <span
                    key={idx}
                    style={{
                      backgroundColor:
                        settings.themeMode === 'dark'
                          ? STOCK_COLOR_META[col].darkSwatch
                          : STOCK_COLOR_META[col].swatch,
                    }}
                    className="h-2 w-2 rounded-full border border-black/10"
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Calm search & filter row */}
      <div className="flex flex-wrap items-center gap-2.5 border-y border-border py-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search quotes, authors, books, or notes…"
            className="w-full rounded-full border border-border bg-card py-1.5 pl-9 pr-4 font-serif text-[15px] text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            audioEngine.play('plop');
            setOnlyFavorites((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-sans text-xs transition-colors ${
            onlyFavorites
              ? 'border-amber-500/50 bg-amber-400/20 text-amber-800 dark:text-amber-300'
              : 'border-border bg-card text-ink-soft hover:border-accent/40'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`} /> Favorites
        </button>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as CardKind | 'all')}
          className="rounded-full border border-border bg-card px-3 py-1.5 font-sans text-xs text-ink-soft focus:border-accent focus:outline-none"
        >
          <option value="all">All kinds</option>
          {(Object.keys(CARD_KIND_META) as CardKind[]).map((k) => (
            <option key={k} value={k}>
              {CARD_KIND_META[k].label}
            </option>
          ))}
        </select>

        {selectedThemeId && (
          <button
            type="button"
            onClick={() => setThemeFilter(null)}
            className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 font-sans text-xs text-accent"
          >
            {themes.find((t) => t.id === selectedThemeId)?.name}
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Ruled index card wall */}
      {filteredCards.length === 0 ? (
        <p className="py-16 text-center font-hand text-2xl text-ink-muted">
          No index cards match this filter yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredCards.map((card) => (
            <IndexCard
              key={card.id}
              card={card}
              themes={themes}
              compact
              onOpenSource={(c) => openBacktrack(c.id)}
              onThemeClick={(tid) => setThemeFilter(tid)}
              onDelete={(c) => void moveToTrash(c.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
