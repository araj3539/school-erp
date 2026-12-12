import { Bell, Command, Menu, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useUIStore } from "../../store/uiStore";
import { useAuth } from "../../hooks";
import { useAuthStore } from "../../store/authStore";
import { getPageTitle } from "../../hooks/useDocumentTitle";
import api from "../../lib/api";

function getGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function Header() {
  const { sidebarOpen, toggleSidebar, setCommandPaletteOpen } = useUIStore();
  const { user, hasPermission } = useAuth();
  const { activeSchoolId, availableSchools } = useAuthStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const today = new Date();
  const initials = user?.email?.charAt(0).toUpperCase() || "U";
  const canViewNotifications = ["notices:read", "notices:read:own", "notices:read:child"].some(hasPermission);
  const pageTitle = getPageTitle(pathname);
  const activeSchool = availableSchools.find((s) => s.id === activeSchoolId);

  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count", user?._id ?? user?.email, user?.schoolId ?? activeSchoolId],
    queryFn: async () => (await api.get("/notifications", { params: { page: 1, limit: 1, unreadOnly: true } })).data as { unread?: number },
    enabled: Boolean(user) && canViewNotifications && Boolean(user?.schoolId || activeSchoolId),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const unreadCount = unreadQuery.data?.unread ?? 0;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div className="flex min-h-[4.5rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 lg:hidden">
            <p className="truncate text-base font-bold tracking-tight text-slate-950">{pageTitle || "School ERP"}</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-600">Management workspace</p>
          </div>

          <div className="hidden min-w-0 lg:block">
            {pathname === "/dashboard" || !pageTitle ? (
              <>
                <p className="text-sm font-semibold text-slate-900">{getGreeting(today)}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {today.toLocaleDateString("en-IN", { weekday: "long", month: "long", day: "numeric" })}
                  {activeSchool ? ` · ${activeSchool.name}` : ""}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Link to="/dashboard" className="font-medium transition hover:text-primary-700">
                    Dashboard
                  </Link>
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold text-primary-700">{pageTitle}</span>
                </div>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{pageTitle}</p>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="focus-ring hidden items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-xs font-medium text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-800 sm:inline-flex"
            aria-label="Open quick navigation command palette"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Quick jump…</span>
            <kbd className="inline-flex items-center gap-0.5"><Command className="h-2.5 w-2.5" aria-hidden="true" />K</kbd>
          </button>

          <time dateTime={today.toISOString().slice(0, 10)} className="hidden text-xs font-medium text-slate-500 xl:block">
            {today.toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" })}
          </time>

          {canViewNotifications && (
            <button
              type="button"
              onClick={() => navigate("/notifications")}
              aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : "Open notifications"}
              className="focus-ring relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex min-w-[1.1rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          )}

          <div className="hidden h-8 w-px bg-slate-200 sm:block" aria-hidden="true" />
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-sm font-bold text-white shadow-sm shadow-primary-600/20"
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="hidden min-w-0 md:block">
              <p className="max-w-44 truncate text-sm font-semibold text-slate-800">{user?.email || "User"}</p>
              <p className="text-xs capitalize text-slate-500">{user?.role?.replace(/_/g, " ") || "Account"}</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
