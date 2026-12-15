import { useUIStore } from "../../store/uiStore";

export function AmbientBackdrop() {
  const theme = useUIStore((state) => state.theme);
  const isObsidian = theme === "obsidian";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Subtle architectural coordinate dot-grid */}
      <div className="cyber-grid-bg absolute inset-0 opacity-75" />

      {/* Top-right luminous cyan/teal aurora orb */}
      <div
        className="animate-aurora-drift absolute -right-28 -top-32 h-[34rem] w-[34rem] rounded-full blur-[120px]"
        style={{
          background: isObsidian
            ? "radial-gradient(circle, rgba(34,211,238,0.22) 0%, rgba(14,165,233,0.06) 52%, transparent 72%)"
            : "radial-gradient(circle, rgba(34,211,238,0.24) 0%, rgba(20,184,166,0.08) 54%, transparent 72%)",
        }}
      />

      {/* Bottom-left indigo-violet holographic nebula */}
      <div
        className="animate-aurora-drift absolute -bottom-40 left-1/4 h-[32rem] w-[32rem] rounded-full blur-[130px]"
        style={{
          animationDelay: "-6s",
          background: isObsidian
            ? "radial-gradient(circle, rgba(99,102,241,0.22) 0%, rgba(139,92,246,0.06) 52%, transparent 72%)"
            : "radial-gradient(circle, rgba(99,102,241,0.14) 0%, rgba(56,189,248,0.06) 52%, transparent 72%)",
        }}
      />

      {/* Mid-right emerald energy glow */}
      <div
        className="absolute right-1/4 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full blur-[110px]"
        style={{
          background: isObsidian
            ? "radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 70%)"
            : "radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%)",
        }}
      />
    </div>
  );
}
