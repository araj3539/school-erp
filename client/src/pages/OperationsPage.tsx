import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, BookOpen, Bus, Package, Sparkles, Users } from "lucide-react";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import { useAuth } from "../hooks";

const modules = [
  {
    name: "Staff & HR",
    description: "People directory, department analytics, employment roles, and onboarding.",
    path: "/staff",
    icon: Users,
    meta: "Workforce Deck",
    tone: "bg-cyan-500/12 text-cyan-600",
  },
  {
    name: "Library",
    description: "Book catalog, physical accession copies, active circulation, and fine tracking.",
    path: "/library",
    icon: BookOpen,
    meta: "Circulation OS",
    tone: "bg-indigo-500/12 text-indigo-600",
  },
  {
    name: "Transport",
    description: "Bus routes, sequenced stops, fleet seat capacity, and student rider allocations.",
    path: "/transport",
    icon: Bus,
    meta: "Mobility Fleet",
    tone: "bg-emerald-500/12 text-emerald-600",
  },
  {
    name: "Inventory",
    description: "SKU stock ledger, low-stock reorder telemetry, and audited stock movements.",
    path: "/inventory",
    icon: Package,
    meta: "Supply Telemetry",
    tone: "bg-amber-500/12 text-amber-600",
  },
];

export default function OperationsPage() {
  const { hasPermission } = useAuth();
  const availableModules = modules.filter((module) => hasPermission(`${module.path.slice(1)}:read`));

  return (
    <div className="space-y-6">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8"
      >
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
        </div>
        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
            <span className="telemetry-dot" />
            Operations Command Hub
          </div>
          <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
            <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />
            <span>
              School{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                Operations
              </span>
            </span>
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            Manage non-teaching personnel, library circulation, bus fleet capacity, and campus inventory from one
            unified hub.
          </p>
        </div>
      </motion.section>

      <StaggerGroup className="grid gap-4 sm:grid-cols-2">
        {availableModules.map(({ name, description, path, icon: Icon, meta, tone }) => (
          <StaggerItem key={path}>
            <Link
              to={path}
              className="group block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <SpotlightCard className="flex h-full items-start gap-4 p-6 transition-transform duration-200 group-hover:-translate-y-1">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-primary-700">
                        {meta}
                      </p>
                      <h2 className="font-display mt-1 text-lg font-bold text-slate-950">{name}</h2>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-primary-600" />
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
                </div>
              </SpotlightCard>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>
    </div>
  );
}
