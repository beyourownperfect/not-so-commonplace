import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="print:hidden fixed bottom-[calc(var(--tabbar)+16px)] left-4 z-[75] flex max-w-[calc(100vw-32px)] items-center gap-4 border-2 border-ink bg-card px-5 py-2.5 shadow-card-hover">
      <span className="font-note text-[17px] text-ink">A new version is ready.</span>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="btn-red !min-h-[44px]"
      >
        Refresh
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="btn-text"
      >
        Later
      </button>
    </div>
  );
}
