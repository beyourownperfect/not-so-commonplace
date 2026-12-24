import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="print:hidden fixed bottom-5 left-5 z-[75] flex items-center gap-3 rounded-xl border border-accent/40 bg-card px-4 py-2.5 shadow-card-hover">
      <span className="font-note text-[17px] text-ink">A quiet update is ready.</span>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-full bg-accent px-3 py-1 font-sans text-[11px] font-medium text-paper"
      >
        Refresh
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="font-sans text-[11px] text-ink-muted hover:text-ink"
      >
        Later
      </button>
    </div>
  );
}
