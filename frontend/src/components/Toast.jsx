import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  if (!toast) return null;

  const styles = {
    success:
      'border-emerald-200 bg-white text-[#0F172A] dark:border-emerald-500/30 dark:bg-slate-900 dark:text-slate-100',
    error:
      'border-red-200 bg-white text-[#0F172A] dark:border-red-500/30 dark:bg-slate-900 dark:text-slate-100',
    info: 'border-blue-200 bg-white text-[#0F172A] dark:border-blue-500/30 dark:bg-slate-900 dark:text-slate-100',
  };

  const icons = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
    error: <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />,
    info: <Info className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />,
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-5 z-50 max-w-md animate-sift-in sm:right-6"
    >
      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-[0_12px_36px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.5)] ${
          styles[toast.type] || styles.info
        }`}
      >
        <div className="mt-0.5">{icons[toast.type] || icons.info}</div>
        <p className="text-sm font-medium leading-snug">{toast.message}</p>
        <button
          type="button"
          onClick={onClose}
          className="ml-1 rounded-md p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
