import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export default function Toast({ toast, onClose }) {
  const accentBorder = {
    success: 'border-emerald-500/25',
    error: 'border-red-500/30',
    info: 'border-[var(--border-hover)]',
  };

  const icons = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />,
    error: <AlertCircle className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />,
    info: <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />,
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-[70] max-w-md sm:right-5 sm:bottom-5"
    >
      <AnimatePresence mode="wait">
        {toast ? (
          <motion.div
            key={`${toast.type}-${toast.message}`}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-[var(--bg-card)] px-3.5 py-2.5 text-[var(--text-primary)] shadow-[0_14px_40px_rgba(0,0,0,0.22)] backdrop-blur-md dark:shadow-[0_14px_40px_rgba(0,0,0,0.58)] ${
              accentBorder[toast.type] || accentBorder.info
            }`}
          >
            <div className="mt-0.5">{icons[toast.type] || icons.info}</div>
            <p className="text-xs font-medium leading-snug sm:text-sm">{toast.message}</p>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-md p-0.5 text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
