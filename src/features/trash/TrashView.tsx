import { FormattedQuote } from '../../components/FormattedQuote';
import { count, sourceLine } from '../../lib/vault';
import { useAppStore } from '../../store/useAppStore';

export function TrashView() {
  const cards = useAppStore((s) => s.cards);
  const restoreFromTrash = useAppStore((s) => s.restoreFromTrash);
  const deletePermanently = useAppStore((s) => s.deletePermanently);
  const emptyTrash = useAppStore((s) => s.emptyTrash);

  const trash = cards
    .filter((c) => c.status === 'trash')
    .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));

  return (
    <section className="wrap flex flex-col gap-7 pb-14 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h1 className="title-xl">Trash</h1>
        {trash.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Delete ${count(trash.length, 'quote')} for good? This cannot be undone.`)) {
                void emptyTrash();
              }
            }}
            className="btn-line"
          >
            Empty the Trash
          </button>
        )}
      </div>
      {trash.length === 0 ? (
        <p className="text-[18px]">Nothing here. Quotes you let go wait here until you empty it.</p>
      ) : (
        <ul className="flex max-w-[820px] flex-col gap-8">
          {trash.map((c) => (
            <li key={c.id} className="flex flex-col gap-1.5">
              <p className="font-hand text-[20px] leading-[1.42] [overflow-wrap:anywhere]">
                <FormattedQuote text={c.text} />
              </p>
              <p className="text-base">{sourceLine(c)}</p>
              <div className="flex flex-wrap gap-x-6">
                <button type="button" onClick={() => void restoreFromTrash(c.id)} className="btn-text">
                  Bring it back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Delete this quote for good? This cannot be undone.')) {
                      void deletePermanently(c.id);
                    }
                  }}
                  className="btn-text"
                >
                  Delete for good
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
