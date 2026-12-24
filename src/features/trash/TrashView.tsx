import { Trash2 } from 'lucide-react';
import { IndexCard } from '../../components/IndexCard';
import { useAppStore } from '../../store/useAppStore';

export function TrashView() {
  const cards = useAppStore((s) => s.cards);
  const themes = useAppStore((s) => s.themes);
  const restoreFromTrash = useAppStore((s) => s.restoreFromTrash);
  const deletePermanently = useAppStore((s) => s.deletePermanently);
  const emptyTrash = useAppStore((s) => s.emptyTrash);

  const trash = cards.filter((c) => c.status === 'trash');

  return (
    <section className="space-y-6 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-hand text-4xl text-ink">Trash Bin</h2>
          <p className="font-serif text-[16px] text-ink-soft">
            Discarded highlights rest here safely until you choose to restore or let them go forever.
          </p>
        </div>
        {trash.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Permanently delete ${trash.length} discarded note(s)?`)) {
                void emptyTrash();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 px-4 py-1.5 font-sans text-xs text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" /> Empty Bin ({trash.length})
          </button>
        )}
      </div>

      {trash.length === 0 ? (
        <p className="py-20 text-center font-hand text-2xl text-ink-muted">
          The bin is empty. Nothing lost.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {trash.map((card) => (
            <IndexCard
              key={card.id}
              card={card}
              themes={themes}
              compact
              onRestore={(c) => void restoreFromTrash(c.id)}
              onDelete={(c) => void deletePermanently(c.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
