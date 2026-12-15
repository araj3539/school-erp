import { MoonStar, Sparkles } from "lucide-react";
import { useUIStore } from "../../store/uiStore";
import { cn } from "../../utils";

export function ThemeToggle({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { theme, toggleTheme } = useUIStore();
  const isObsidian = theme === "obsidian";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isObsidian ? "Switch to Aurora daylight glass theme" : "Switch to Obsidian cyber dark theme"}
      title={isObsidian ? "Aurora Glass Mode" : "Obsidian Cyber Mode"}
      className={cn(
        "focus-ring group relative inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-all duration-200",
        isObsidian
          ? "border-cyan-400/35 bg-cyan-500/15 text-cyan-200 shadow-[0_0_20px_-6px_rgba(34,211,238,0.55)] hover:border-cyan-300/60 hover:bg-cyan-500/25"
          : "border-slate-200/90 bg-white/85 text-slate-700 shadow-sm hover:border-primary-400/70 hover:bg-white hover:text-primary-700",
        className,
      )}
    >
      {isObsidian ? (
        <Sparkles className="h-3.5 w-3.5 text-cyan-300 transition-transform duration-300 group-hover:rotate-12" aria-hidden="true" />
      ) : (
        <MoonStar className="h-3.5 w-3.5 text-primary-600 transition-transform duration-300 group-hover:-rotate-12" aria-hidden="true" />
      )}
      {!compact && <span className="hidden sm:inline">{isObsidian ? "Obsidian" : "Aurora"}</span>}
    </button>
  );
}
