import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';

export function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  return (
    <div role="status" className="pointer-events-none fixed bottom-[calc(var(--tabbar)+16px)] left-4 right-4 z-[70] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto max-w-[420px] border-2 border-pine px-5 py-3 text-left text-base font-semibold text-pine ${
              t.tone === 'joy' ? 'bg-sun' : t.tone === 'warn' ? 'bg-dawn' : 'bg-white'
            }`}
          >
            {t.message}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
