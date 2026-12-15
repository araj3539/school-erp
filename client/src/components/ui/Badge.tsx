import { cn } from "../../utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "success" | "warning" | "danger" | "info" | "default" | "secondary";
  className?: string;
}

export function Badge({ children, variant = "default", className }: BadgeProps) {
  const variants = {
    default: "border-slate-300/70 bg-slate-500/10 text-slate-700",
    secondary: "border-slate-200/80 bg-slate-500/5 text-slate-600",
    success: "border-emerald-400/40 bg-emerald-500/12 text-emerald-700",
    warning: "border-amber-400/40 bg-amber-500/12 text-amber-800",
    danger: "border-rose-400/40 bg-rose-500/12 text-rose-700",
    info: "border-cyan-400/40 bg-cyan-500/12 text-cyan-800",
  };
  return <span className={cn("badge backdrop-blur-sm", variants[variant], className)}>{children}</span>;
}
