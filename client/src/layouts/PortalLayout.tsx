import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { Suspense, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  Bell,
  BriefcaseBusiness,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  Command,
  CreditCard,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn } from "../utils";
import api from "../lib/api";
import { PageLoader } from "../components/ui/Spinner";
import { AmbientBackdrop } from "../components/ui/AmbientBackdrop";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { KeyboardShortcutHud } from "../components/workspace/KeyboardShortcutHud";

interface PortalNavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  permissions: string[];
  roles?: string[];
}

const PORTAL_NAV: PortalNavItem[] = [
  { label: "Home", path: "/dashboard", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />, permissions: [] },
  { label: "Notifications", path: "/notifications", icon: <Bell className="h-4 w-4" aria-hidden="true" />, permissions: ["notices:read", "notices:read:own", "notices:read:child"] },
  { label: "Family workspace", path: "/parent-workspace", icon: <HeartHandshake className="h-4 w-4" aria-hidden="true" />, permissions: ["students:read:child"], roles: ["parent"] },
  { label: "Teaching workspace", path: "/teacher-workspace", icon: <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />, permissions: ["attendance:read", "timetable:read:own"], roles: ["teacher"] },
  { label: "Homework", path: "/teacher-homework", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />, permissions: ["homework:write"], roles: ["teacher"] },
  { label: "Attendance", path: "/portal-attendance", icon: <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />, permissions: ["attendance:read:own", "attendance:read:child"], roles: ["student", "parent"] },
  { label: "Homework", path: "/homework", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />, permissions: ["homework:read:own", "homework:read:child"], roles: ["student", "parent"] },
  { label: "Results", path: "/portal-results", icon: <Award className="h-4 w-4" aria-hidden="true" />, permissions: ["results:read:own", "results:read:child"], roles: ["student", "parent"] },
  { label: "Fees", path: "/portal-fees", icon: <CreditCard className="h-4 w-4" aria-hidden="true" />, permissions: ["fees:read:own", "fees:read:child"], roles: ["student", "parent"] },
  { label: "Timetable", path: "/portal-timetable", icon: <CalendarClock className="h-4 w-4" aria-hidden="true" />, permissions: ["timetable:read:own", "timetable:read:child"], roles: ["teacher", "student", "parent"] },
  { label: "Notices", path: "/portal-notices", icon: <Bell className="h-4 w-4" aria-hidden="true" />, permissions: ["notices:read"], roles: ["teacher", "student", "parent"] },
  { label: "Students", path: "/students", icon: <Users className="h-4 w-4" aria-hidden="true" />, permissions: ["students:read"], roles: ["teacher"] },
];

function roleLabel(role?: string) {
  return role ? role.replace(/_/g, " ") : "";
}

function NavItems({ items, pathname, onNavigate }: { items: PortalNavItem[]; pathname: string; onNavigate?: () => void }) {
  return (
    <>
      {items.map((item) => {
        const active = pathname === item.path || (item.path !== "/dashboard" && pathname.startsWith(`${item.path}/`));
        return (
          <NavLink
            key={`${item.path}-${item.label}`}
            to={item.path}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300",
              active ? "font-semibold text-white" : "text-slate-300 hover:translate-x-0.5 hover:bg-cyan-400/10 hover:text-white",
            )}
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </>
  );
}

export function PortalLayout() {
  useDocumentTitle();
  const { user, hasPermission, logout } = useAuth();
  const { setCommandPaletteOpen } = useUIStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const items = useMemo(
    () =>
      PORTAL_NAV.filter(
        (item) => (!item.roles || item.roles.includes(user?.role ?? "")) && (item.permissions.length === 0 || item.permissions.some(hasPermission)),
      ),
    [user?.role, hasPermission],
  );
  const primary = items.filter((item) =>
    ["/dashboard", "/parent-workspace", "/teacher-workspace", "/portal-attendance", "/homework", "/teacher-homework"].includes(item.path),
  );
  const secondary = items.filter((item) => !primary.includes(item));

  useEffect(() => setOpen(false), [location.pathname, location.search]);

  const canViewNotifications = ["notices:read", "notices:read:own", "notices:read:child"].some(hasPermission);
  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count", user?._id ?? user?.email, user?.schoolId],
    queryFn: async () =>
      (await api.get("/notifications", { params: { page: 1, limit: 1, unreadOnly: true } })).data as { unread?: number },
    enabled: Boolean(user) && canViewNotifications,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const unreadCount = unreadQuery.data?.unread ?? 0;

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await api.post("/auth/logout");
    } catch {
      /* local session is still cleared */
    } finally {
      setIsLoggingOut(false);
      logout();
    }
  };
  const today = new Date();

  return (
    <div className="relative min-h-screen text-slate-900">
      <AmbientBackdrop />
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
      >
        Skip to content
      </a>

      <aside
        data-workspace-nav
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 border-r border-cyan-400/15 transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Portal sidebar"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-cyan-400/15 bg-black/25 px-5">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 via-primary-500/20 to-indigo-500/25 text-cyan-200 ring-1 ring-cyan-300/35 shadow-[0_0_20px_-4px_rgba(34,211,238,0.5)]"
                aria-hidden="true"
              >
                <GraduationCap size={19} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300">School ERP</p>
                <p className="font-display text-sm font-bold capitalize text-white">{roleLabel(user?.role)} portal</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-2 text-cyan-200 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav id="portal-navigation" aria-label="Portal navigation" className="flex-1 overflow-y-auto p-4">
            <p className="px-3 pb-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300/65">
              Workspace
            </p>
            <div className="space-y-1">
              <NavItems items={primary} pathname={location.pathname} onNavigate={() => setOpen(false)} />
            </div>
            {secondary.length > 0 && (
              <>
                <p className="px-3 pb-2 pt-7 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300/65">
                  School
                </p>
                <div className="space-y-1">
                  <NavItems items={secondary} pathname={location.pathname} onNavigate={() => setOpen(false)} />
                </div>
              </>
            )}
          </nav>

          <div className="border-t border-cyan-400/15 bg-black/25 p-4">
            <div className="flex items-center gap-3 rounded-2xl border border-cyan-400/15 bg-white/[0.04] px-3 py-3">
              <div
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-sm font-bold text-slate-950 shadow-sm"
                aria-hidden="true"
              >
                {user?.email?.charAt(0).toUpperCase()}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#071622]" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{user?.email}</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-200/80">
                  {roleLabel(user?.role)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {isLoggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="min-h-screen lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/80 backdrop-blur-2xl">
          <div className="flex min-h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={open}
                aria-controls="portal-navigation"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-950">{user?.email}</p>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary-700">
                  {roleLabel(user?.role)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="focus-ring hidden items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-primary-400/70 hover:bg-white hover:text-slate-900 sm:inline-flex"
                aria-label="Open quick navigation command palette"
              >
                <Search className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                <span>Quick jump</span>
                <kbd className="inline-flex items-center gap-0.5">
                  <Command className="h-2.5 w-2.5" aria-hidden="true" />K
                </kbd>
              </button>

              <ThemeToggle />

              {canViewNotifications && (
                <button
                  type="button"
                  onClick={() => navigate("/notifications")}
                  aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : "Open notifications"}
                  className="focus-ring relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 flex min-w-[1rem] items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-600 px-1 text-[9px] font-bold leading-4 text-white shadow-[0_0_12px_rgba(244,63,94,0.75)] ring-2 ring-white">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>
              )}

              <span className="hidden rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-600 sm:inline-flex">
                {today.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
              </span>
            </div>
          </div>
        </header>

        <main id="portal-main" tabIndex={-1} className="mx-auto w-full max-w-7xl p-4 focus:outline-none sm:p-6 lg:p-8">
          <Suspense key={location.pathname} fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <KeyboardShortcutHud />
    </div>
  );
}
