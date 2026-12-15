import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useUIStore } from "../../store/uiStore";
import { cn } from "../../utils";
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  BarChart3,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  Search,
  Settings,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../../hooks";
import { useAuthStore } from "../../store/authStore";
import api from "../../lib/api";

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  permissions?: string[];
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", path: "/dashboard", icon: <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" /> },
  { label: "Analytics", path: "/analytics", icon: <Activity className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["reports:read"] },
  { label: "Notices", path: "/notices", icon: <Megaphone className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["notices:read"] },

  { label: "Students", path: "/students", icon: <Users className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:read"] },
  { label: "Admissions", path: "/admissions/enquiries", icon: <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:read"], roles: ["principal", "accountant", "super_admin"] },
  { label: "At-Risk Students", path: "/students/at-risk", icon: <AlertTriangle className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:read"], roles: ["principal", "teacher", "super_admin"] },
  { label: "Behaviour", path: "/behaviour", icon: <ShieldAlert className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:read"], roles: ["principal", "teacher", "super_admin"] },
  { label: "Teachers", path: "/teachers", icon: <UserCheck className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["teachers:read"] },
  { label: "Teacher Absences", path: "/teacher-absences", icon: <UserCheck className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["teachers:write"], roles: ["principal", "accountant", "super_admin"] },
  { label: "Classes", path: "/classes", icon: <Building2 className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["classes:read"] },
  { label: "Attendance", path: "/attendance", icon: <Calendar className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["attendance:read"] },
  { label: "Timetable", path: "/timetable", icon: <CalendarClock className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["timetable:read", "timetable:read:own", "timetable:read:child"] },
  { label: "School Calendar", path: "/calendar", icon: <CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["school:read"] },
  { label: "Homework", path: "/homework", icon: <ClipboardList className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["homework:read", "homework:read:own", "homework:read:child"] },
  { label: "Exams & Results", path: "/exams", icon: <BookOpen className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["exams:read", "marks:read", "results:read", "results:read:own", "results:read:child"] },
  { label: "Result Templates", path: "/result-templates", icon: <GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["results:templates:read", "results:templates:write"], roles: ["principal", "accountant", "super_admin"] },
  { label: "PTM", path: "/ptm", icon: <HeartHandshake className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["school:write"], roles: ["principal", "accountant", "super_admin"] },

  { label: "Fees", path: "/fees", icon: <DollarSign className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["fees:read"] },
  { label: "Fee Operations", path: "/fee-operations", icon: <Wallet className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["fees:read"], roles: ["principal", "accountant", "super_admin"] },
  { label: "Payment Allocation", path: "/payment-allocation", icon: <CreditCard className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["payments:read"], roles: ["principal", "accountant", "super_admin"] },
  { label: "Operations", path: "/operations", icon: <BriefcaseBusiness className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["staff:read", "library:read", "transport:read", "inventory:read"] },
  { label: "Inventory", path: "/inventory", icon: <Package className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["inventory:read"] },
  { label: "Reports", path: "/reports", icon: <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["reports:read"] },
  { label: "Student Import & Export", path: "/students/bulk", icon: <FileSpreadsheet className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:write"] },
  { label: "Document Recovery", path: "/document-recovery", icon: <ArchiveRestore className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["students:read"], roles: ["principal", "accountant", "super_admin"] },
  { label: "Settings", path: "/settings", icon: <Settings className="h-[18px] w-[18px]" aria-hidden="true" />, permissions: ["settings:read"] },
];

const groups = [
  { label: "Overview", paths: ["/dashboard", "/analytics", "/notices"] },
  {
    label: "School life",
    paths: [
      "/students",
      "/admissions/enquiries",
      "/students/at-risk",
      "/behaviour",
      "/teachers",
      "/teacher-absences",
      "/classes",
      "/attendance",
      "/timetable",
      "/calendar",
      "/homework",
      "/exams",
      "/result-templates",
      "/ptm",
    ],
  },
  {
    label: "Administration",
    paths: [
      "/fees",
      "/fee-operations",
      "/payment-allocation",
      "/operations",
      "/inventory",
      "/reports",
      "/students/bulk",
      "/document-recovery",
      "/settings",
    ],
  },
];

function formatRole(role?: string) {
  return role ? role.replace(/_/g, " ") : "";
}

export function Sidebar() {
  const location = useLocation();
  const { sidebarOpen, setSidebarOpen } = useUIStore();
  const { user, hasPermission, logout } = useAuth();
  const { activeSchoolId, availableSchools, setActiveSchoolId } = useAuthStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [query, setQuery] = useState("");
  const filteredItems = NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.includes(user?.role ?? "")) &&
      (!item.permissions || item.permissions.some((p) => hasPermission(p))),
  );

  useEffect(() => {
    setSidebarOpen(false);
    setQuery("");
  }, [location.pathname, setSidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen, setSidebarOpen]);

  const isItemActive = (path: string) => {
    const { pathname } = location;
    if (pathname === path) return true;
    if (!pathname.startsWith(`${path}/`)) return false;
    if (path === "/students" && (pathname.startsWith("/students/bulk") || pathname.startsWith("/students/at-risk"))) return false;
    return true;
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await api.post("/auth/logout");
    } catch (_error) {
      /* local session is still cleared */
    } finally {
      setIsLoggingOut(false);
      logout();
    }
  };

  return (
    <>
      <aside
        id="app-sidebar"
        data-workspace-nav
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 -translate-x-full border-r border-cyan-400/15 transition-transform duration-200 lg:translate-x-0",
          sidebarOpen && "translate-x-0",
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-[4.5rem] items-center justify-between border-b border-cyan-400/15 bg-black/25 px-5">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 via-primary-500/20 to-indigo-500/25 text-cyan-200 ring-1 ring-cyan-300/35 shadow-[0_0_20px_-4px_rgba(34,211,238,0.5)]"
                aria-hidden="true"
              >
                <GraduationCap size={20} />
              </div>
              <div>
                <h1 className="font-display text-[15px] font-bold tracking-tight text-white">School ERP</h1>
                <p className="mt-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-cyan-300/80">
                  Campus OS
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-cyan-200 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {user?.role === "super_admin" && availableSchools.length > 0 && (
            <div className="border-b border-cyan-400/15 bg-black/20 px-4 py-3">
              <label htmlFor="active-school" className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300/80">
                Active school
              </label>
              <select
                id="active-school"
                value={activeSchoolId ?? ""}
                onChange={(event) => setActiveSchoolId(event.target.value || null)}
                className="w-full rounded-xl border border-cyan-400/25 bg-[#0a1d2b] px-3 py-2 text-xs font-semibold text-white shadow-sm outline-none transition focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/25"
              >
                {availableSchools.map((school) => (
                  <option key={school.id} value={school.id} className="bg-[#06151e] text-white">
                    {school.name} ({school.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
            <label className="nav-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Find a section"
                placeholder="Find a section"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {groups.map((group) => {
              const items = group.paths.flatMap((path) =>
                filteredItems.filter(
                  (item) => item.path === path && item.label.toLowerCase().includes(query.trim().toLowerCase()),
                ),
              );
              if (!items.length) return null;
              return (
                <section className="nav-section" key={group.label}>
                  <h2>{group.label}</h2>
                  <div className="space-y-0.5">
                    {items.map((item) => (
                      <Link
                        key={item.path}
                        to={item.path}
                        aria-current={isItemActive(item.path) ? "page" : undefined}
                        className="nav-destination"
                      >
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
            {!filteredItems.some((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())) && (
              <p className="mt-4 px-3 text-sm text-cyan-200/70" role="status">
                No matching sections
              </p>
            )}
          </nav>

          <div className="border-t border-cyan-400/15 bg-black/25 p-3">
            <div className="rounded-2xl border border-cyan-400/15 bg-white/[0.04] p-3">
              <div className="flex items-center gap-3 px-1">
                <div
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-sm"
                  aria-hidden="true"
                >
                  <span className="text-sm font-bold">{user?.email?.charAt(0).toUpperCase()}</span>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#071622]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white" title={user?.email}>
                    {user?.email}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-200/80">
                    {formatRole(user?.role)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="mt-3 flex min-h-9 w-full items-center gap-3 rounded-xl px-3 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:pointer-events-none disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      </aside>
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 cursor-default bg-slate-950/55 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        />
      )}
    </>
  );
}
