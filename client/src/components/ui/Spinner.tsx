import { Loader2 } from "lucide-react";
import { cn } from "../../utils";

interface SpinnerProps {
  className?: string;
  label?: string;
}
export function Spinner({ className, label = "Loading" }: SpinnerProps) {
  return (
    <span role="status" aria-label={label} className="inline-flex">
      <Loader2 className={cn("h-5 w-5 animate-spin text-primary-500", className)} aria-hidden="true" />
    </span>
  );
}

interface PageLoaderProps {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}
export function PageLoader({ label = "Loading workspace...", fullScreen = false, className }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex w-full items-center justify-center px-5",
        fullScreen ? "min-h-[100dvh] bg-slate-50" : "min-h-[50vh]",
        className,
      )}
    >
      <div className="surface relative w-full max-w-xs overflow-hidden p-6 text-center">
        <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-primary-500 via-cyan-400 to-indigo-500" />
        <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500/15 to-cyan-500/20 text-primary-600 ring-1 ring-primary-400/30">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        </div>
        <span className="mt-3.5 block font-mono text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
          {label}
        </span>
      </div>
    </div>
  );
}
