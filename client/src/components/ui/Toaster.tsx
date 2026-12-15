import { X, CheckCircle, AlertCircle, Info } from "lucide-react";
import { cn } from "../../utils";
import type { Toast } from "../../store/uiStore";

interface ToasterProps {
  toasts: Toast[];
  onClose: (id: string) => void;
}

const icons = {
  success: <CheckCircle className="h-5 w-5 text-emerald-500" aria-hidden="true" />,
  error: <AlertCircle className="h-5 w-5 text-rose-500" aria-hidden="true" />,
  info: <Info className="h-5 w-5 text-cyan-500" aria-hidden="true" />,
};

const styles = {
  success: "border-emerald-400/40 bg-white/95 text-slate-900 shadow-[0_18px_48px_-12px_rgba(16,185,129,0.3)]",
  error: "border-rose-400/40 bg-white/95 text-slate-900 shadow-[0_18px_48px_-12px_rgba(244,63,94,0.3)]",
  info: "border-cyan-400/40 bg-white/95 text-slate-900 shadow-[0_18px_48px_-12px_rgba(6,182,212,0.3)]",
};

const barColors = {
  success: "bg-gradient-to-r from-emerald-500 to-teal-400",
  error: "bg-gradient-to-r from-rose-500 to-red-400",
  info: "bg-gradient-to-r from-cyan-500 to-indigo-400",
};

export function Toaster({ toasts, onClose }: ToasterProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[calc(100vw-2.5rem)] max-w-md flex-col gap-2.5 sm:w-auto sm:min-w-[330px]"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.type === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 backdrop-blur-xl",
            styles[toast.type],
          )}
        >
          <div className="mt-0.5 shrink-0">{icons[toast.type]}</div>
          <p className="flex-1 text-sm font-semibold leading-5">{toast.message}</p>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                onClose(toast.id);
              }}
              className="focus-ring shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => onClose(toast.id)}
            aria-label="Dismiss notification"
            className="focus-ring shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          {toast.durationMs && (
            <span
              aria-hidden="true"
              className={cn("absolute inset-x-0 bottom-0 h-[3px] origin-left", barColors[toast.type])}
              style={{ animation: `toast-progress ${toast.durationMs}ms linear forwards` }}
            />
          )}
        </div>
      ))}
    </div>
  );
}
