import { forwardRef, ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../utils";

export interface PremiumButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "outline" | "ghost" | "gradient";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  glow?: boolean;
}

const baseStyles =
  "group relative inline-flex min-h-10 items-center justify-center overflow-hidden rounded-xl font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";

const variants = {
  primary:
    "bg-gradient-to-r from-primary-600 to-cyan-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_22px_-6px_rgba(13,148,136,0.5)] hover:brightness-110",
  secondary:
    "border border-slate-200/80 bg-slate-100/90 text-slate-900 hover:bg-slate-200/85",
  danger:
    "bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-[0_8px_20px_-6px_rgba(225,29,72,0.45)] hover:brightness-110",
  outline:
    "border border-slate-300/80 bg-white/85 text-slate-700 shadow-sm backdrop-blur-md hover:border-primary-400/70 hover:bg-white hover:text-primary-700",
  ghost:
    "text-slate-600 hover:bg-slate-100/80 hover:text-slate-950",
  gradient:
    "bg-gradient-to-r from-primary-500 via-cyan-500 to-indigo-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_28px_-6px_rgba(6,182,212,0.52)] hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_14px_34px_-6px_rgba(99,102,241,0.55)]",
};

const sizes = {
  sm: "px-3.5 py-2 text-xs",
  md: "px-5 py-2.5 text-sm",
  lg: "px-7 py-3 text-base",
};

export const PremiumButton = forwardRef<HTMLButtonElement, PremiumButtonProps>(
  ({ className, variant = "primary", size = "md", disabled, loading = false, glow = false, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(baseStyles, variants[variant], glow && "shadow-glow", sizes[size], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  ),
);
PremiumButton.displayName = "PremiumButton";
