import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { Activity, Cpu, GraduationCap, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { PageLoader } from "../components/ui/Spinner";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export function AuthLayout() {
  useDocumentTitle();

  return (
    <main className="entry-layout">
      {/* Left: 2030 Holographic Campus OS Showcase */}
      <section className="entry-brand" aria-label="School ERP">
        {/* Subtle blueprint coordinate grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(rgba(94,234,212,0.35) 1px, transparent 1px), linear-gradient(to right, rgba(56,189,248,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.06) 1px, transparent 1px)",
            backgroundSize: "28px 28px, 84px 84px, 84px 84px",
          }}
        />

        {/* Animated Orbital Geometric Rings */}
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -bottom-52 -right-44 h-[34rem] w-[34rem] rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_16px_#22d3ee]" />
        </div>
        <div
          aria-hidden="true"
          className="animate-orbit-reverse pointer-events-none absolute -bottom-36 -right-28 h-[24rem] w-[24rem] rounded-full border border-indigo-400/20"
        >
          <span className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-indigo-300 shadow-[0_0_14px_#818cf8]" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-cyan-500/15 blur-[100px]"
        />

        {/* Top Brand Bar */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/25 via-primary-500/20 to-indigo-500/25 text-cyan-200 ring-1 ring-cyan-300/40 shadow-[0_0_24px_-4px_rgba(34,211,238,0.5)]">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-white">School ERP</p>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300/80">
                Campus OS · 2030 Edition
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-200 backdrop-blur-md sm:inline-flex">
            <span className="telemetry-dot" />
            <span>Live Cloud Sync</span>
          </div>
        </div>

        {/* Center Hero Typography + Floating Holographic Telemetry Cards */}
        <div className="relative z-10 my-auto hidden py-10 md:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-white/5 px-3.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-cyan-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>UNIFIED ACADEMIC &amp; FINANCIAL COMMAND</span>
          </div>

          <h1 className="font-display mt-5 text-4xl font-bold leading-[1.03] tracking-[-0.04em] text-white lg:text-6xl">
            Your school
            <br />
            <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
              future workspace.
            </span>
          </h1>

          <p className="mt-5 max-w-md text-sm leading-7 text-slate-300 lg:text-base">
            Real-time attendance governance, live gradebook matrices, zero-fee direct UPI billing, and role-scoped
            portals engineered for modern campuses.
          </p>

          {/* Floating Glass Telemetry Preview Strip */}
          <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
            {[
              { icon: Activity, label: "Attendance", value: "Live Sync", tone: "text-emerald-300" },
              { icon: Zap, label: "UPI Billing", value: "0% Fee", tone: "text-cyan-300" },
              { icon: ShieldCheck, label: "Role Guard", value: "RBAC + Audit", tone: "text-indigo-300" },
            ].map(({ icon: Icon, label, value, tone }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 backdrop-blur-md transition hover:border-cyan-300/35 hover:bg-white/[0.08]"
              >
                <Icon className={`h-4 w-4 ${tone}`} aria-hidden="true" />
                <p className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">{label}</p>
                <p className="mt-0.5 text-xs font-bold text-white">{value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Status Footer */}
        <div className="relative z-10 hidden items-center justify-between border-t border-white/10 pt-5 font-mono text-[11px] text-slate-400 md:flex">
          <span className="inline-flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            Multi-tenant isolated architecture
          </span>
          <span className="text-cyan-300/80">Admin · Teacher · Parent · Student</span>
        </div>
      </section>

      {/* Right: Spatial Frosted Sign-In Portal */}
      <section className="entry-form">
        <div className="absolute right-5 top-5 z-20">
          <ThemeToggle />
        </div>
        <div className="relative z-10 w-full max-w-md">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
