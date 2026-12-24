import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto rounded-xl border px-4 py-2.5 font-note text-[17px] shadow-card-hover ${
              t.tone === 'joy'
                ? 'border-amber-600/30 bg-amber-50 text-amber-950 dark:bg-amber-950/90 dark:text-amber-100'
                : t.tone === 'warn'
                  ? 'border-rose-600/30 bg-rose-50 text-rose-950 dark:bg-rose-950/90 dark:text-rose-100'
                  : 'border-border bg-card text-ink'
            }`}
          >
            {t.message}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
