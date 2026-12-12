import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Bus,
  Calendar,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Command,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Megaphone,
  Package,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks";
import { useModules } from "../../hooks/useModules";
import { useUIStore } from "../../store/uiStore";

interface PaletteItem {
  id: string;
  label: string;
  group: string;
  path: string;
  state?: Record<string, unknown>;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  permissions?: string[];
  roles?: string[];
  moduleId?: string;
  shortcut?: string;
}

const PALETTE_ITEMS: PaletteItem[] = [
  { id: "dashboard", label: "Dashboard", group: "Workspace", path: "/dashboard", keywords: "home overview stats", icon: LayoutDashboard, moduleId: "dashboard", shortcut: "G D" },
  { id: "analytics", label: "Analytics & AI Insights", group: "Workspace", path: "/analytics", keywords: "charts trends ai insights", icon: Activity, permissions: ["reports:read"], moduleId: "dashboard" },
  { id: "notifications", label: "Notifications Inbox", group: "Workspace", path: "/notifications", keywords: "alerts inbox unread", icon: Bell, permissions: ["notices:read", "notices:read:own", "notices:read:child"], moduleId: "notifications" },

  { id: "students", label: "Students Directory", group: "Academics & Care", path: "/students", keywords: "learners admissions profiles", icon: Users, permissions: ["students:read"], moduleId: "students", shortcut: "G S" },
  { id: "new-student", label: "Admit New Student", group: "Quick Actions", path: "/students", state: { openAdmission: true }, keywords: "create add student admission", icon: Plus, permissions: ["students:write"], moduleId: "students", shortcut: "N" },
  { id: "enquiries", label: "Admission Enquiries", group: "Academics & Care", path: "/admissions/enquiries", keywords: "leads pipeline crm admission", icon: UserPlus, permissions: ["students:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "students" },
  { id: "at-risk", label: "At-Risk Students", group: "Academics & Care", path: "/students/at-risk", keywords: "intervention warning risk attendance", icon: AlertTriangle, permissions: ["students:read"], roles: ["principal", "teacher", "super_admin"], moduleId: "students" },
  { id: "behaviour", label: "Student Behaviour", group: "Academics & Care", path: "/behaviour", keywords: "incidents recognition conduct", icon: ShieldAlert, permissions: ["students:read"], roles: ["principal", "teacher", "super_admin"], moduleId: "students" },
  { id: "teachers", label: "Teachers Directory", group: "Academics & Care", path: "/teachers", keywords: "faculty staff educators", icon: UserCheck, permissions: ["teachers:read"], moduleId: "teachers" },
  { id: "teacher-absences", label: "Teacher Absences & Substitutes", group: "Academics & Care", path: "/teacher-absences", keywords: "leave substitute coverage", icon: UserCheck, permissions: ["teachers:write"], roles: ["principal", "accountant", "super_admin"], moduleId: "teachers" },
  { id: "classes", label: "Classes & Sections", group: "Academics & Care", path: "/classes", keywords: "subjects grades sections", icon: Building2, permissions: ["classes:read"], moduleId: "academics" },
  { id: "attendance", label: "Daily Attendance", group: "Academics & Care", path: "/attendance", keywords: "mark register absent present", icon: Calendar, permissions: ["attendance:read"], moduleId: "attendance" },
  { id: "timetable", label: "Class Timetable", group: "Academics & Care", path: "/timetable", keywords: "schedule periods weekly", icon: CalendarClock, permissions: ["timetable:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "timetable" },
  { id: "calendar", label: "School Calendar", group: "Academics & Care", path: "/calendar", keywords: "holidays exams events academic schedule", icon: CalendarDays, permissions: ["school:read"], moduleId: "school" },
  { id: "homework", label: "Homework", group: "Academics & Care", path: "/homework", keywords: "assignments tasks", icon: ClipboardList, permissions: ["homework:read", "homework:read:own", "homework:read:child"], moduleId: "homework" },
  { id: "exams", label: "Exams & Results", group: "Academics & Care", path: "/exams", keywords: "marks grades report cards", icon: BookOpen, permissions: ["exams:read", "marks:read", "results:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "exams" },
  { id: "result-templates", label: "Result Card Templates", group: "Academics & Care", path: "/result-templates", keywords: "report card design template", icon: GraduationCap, permissions: ["results:templates:read", "results:templates:write"], roles: ["principal", "accountant", "super_admin"], moduleId: "exams" },
  { id: "ptm", label: "PTM Management", group: "Academics & Care", path: "/ptm", keywords: "parent teacher meeting appointments", icon: HeartHandshake, permissions: ["school:write"], roles: ["principal", "accountant", "super_admin"], moduleId: "parents" },
  { id: "notices", label: "Notices & Announcements", group: "Workspace", path: "/notices", keywords: "broadcast announcements circulars", icon: Megaphone, permissions: ["notices:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "notices" },

  { id: "fees", label: "Fees & Payments", group: "Finance & Operations", path: "/fees", keywords: "collection receipts dues structures", icon: DollarSign, permissions: ["fees:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "fees" },
  { id: "fee-ops", label: "Fee Operations & Defaulters", group: "Finance & Operations", path: "/fee-operations", keywords: "defaulters ledger bank reconciliation upi", icon: Wallet, permissions: ["fees:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "fees" },
  { id: "manual-alloc", label: "Manual Payment Allocation", group: "Finance & Operations", path: "/payment-allocation", keywords: "allocate fee items", icon: CreditCard, permissions: ["payments:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "fees" },
  { id: "operations", label: "Operations Hub", group: "Finance & Operations", path: "/operations", keywords: "resources hr library transport inventory", icon: BriefcaseBusiness, permissions: ["staff:read", "library:read", "transport:read", "inventory:read"] },
  { id: "staff", label: "Staff & HR", group: "Finance & Operations", path: "/staff", keywords: "employees payroll hr", icon: Users, permissions: ["staff:read"], moduleId: "staff" },
  { id: "library", label: "Library", group: "Finance & Operations", path: "/library", keywords: "books loans copies", icon: BookOpen, permissions: ["library:read"], moduleId: "library" },
  { id: "transport", label: "Transport", group: "Finance & Operations", path: "/transport", keywords: "bus routes vehicles stops", icon: Bus, permissions: ["transport:read"], moduleId: "transport" },
  { id: "inventory", label: "Inventory", group: "Finance & Operations", path: "/inventory", keywords: "stock supplies assets", icon: Package, permissions: ["inventory:read"], moduleId: "inventory" },
  { id: "reports", label: "Reports & Exports", group: "Finance & Operations", path: "/reports", keywords: "excel csv export summary", icon: BarChart3, permissions: ["reports:read"], moduleId: "reports" },

  { id: "student-bulk", label: "Student Import & Export", group: "System", path: "/students/bulk", keywords: "excel bulk upload", icon: FileSpreadsheet, permissions: ["students:write"], moduleId: "students" },
  { id: "doc-recovery", label: "Document Recovery", group: "System", path: "/document-recovery", keywords: "restore r2 backup files", icon: ArchiveRestore, permissions: ["students:read"], roles: ["principal", "accountant", "super_admin"], moduleId: "students" },
  { id: "settings", label: "School Settings", group: "System", path: "/settings", keywords: "school profile academic year calendar users", icon: Settings, permissions: ["settings:read"] },

  // Portal-specific destinations
  { id: "parent-workspace", label: "Family Workspace", group: "Portal", path: "/parent-workspace", keywords: "children summary", icon: HeartHandshake, permissions: ["students:read:child"], roles: ["parent"], moduleId: "parents" },
  { id: "teacher-workspace", label: "Teaching Workspace", group: "Portal", path: "/teacher-workspace", keywords: "today classes schedule", icon: BriefcaseBusiness, permissions: ["attendance:read", "timetable:read:own"], roles: ["teacher"], moduleId: "attendance" },
  { id: "teacher-homework", label: "Assign Homework", group: "Portal", path: "/teacher-homework", keywords: "homework assignments", icon: ClipboardList, permissions: ["homework:write"], roles: ["teacher"], moduleId: "homework" },
  { id: "portal-attendance", label: "My Attendance", group: "Portal", path: "/portal-attendance", keywords: "attendance history", icon: Calendar, permissions: ["attendance:read:own", "attendance:read:child"], roles: ["student", "parent"], moduleId: "portal" },
  { id: "portal-results", label: "Exam Results", group: "Portal", path: "/portal-results", keywords: "marks report card", icon: Award, permissions: ["results:read:own", "results:read:child"], roles: ["student", "parent"], moduleId: "portal" },
  { id: "portal-fees", label: "Fee Statement & UPI Pay", group: "Portal", path: "/portal-fees", keywords: "fees pay online upi", icon: CreditCard, permissions: ["fees:read:own", "fees:read:child"], roles: ["student", "parent"], moduleId: "portal" },
  { id: "portal-timetable", label: "Timetable", group: "Portal", path: "/portal-timetable", keywords: "weekly schedule", icon: CalendarClock, permissions: ["timetable:read:own", "timetable:read:child"], roles: ["teacher", "student", "parent"], moduleId: "portal" },
  { id: "portal-notices", label: "School Notices", group: "Portal", path: "/portal-notices", keywords: "announcements", icon: Megaphone, permissions: ["notices:read"], roles: ["teacher", "student", "parent"], moduleId: "portal" },
];

export function KeyboardShortcutHud({ onFocusSearch }: { onFocusSearch?: () => void }) {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { isModuleEnabled, data: modulesData } = useModules();
  const { commandPaletteOpen: open, setCommandPaletteOpen: setOpen, toggleCommandPalette } = useUIStore();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [sequence, setSequence] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const permittedItems = useMemo(() => {
    const role = user?.role ?? "";
    const hasModulesLoaded = Boolean(modulesData?.length);
    return PALETTE_ITEMS.filter((item) => {
      if (item.roles && !item.roles.includes(role)) return false;
      if (item.permissions && !item.permissions.some((perm) => hasPermission(perm))) return false;
      if (item.moduleId && hasModulesLoaded && !isModuleEnabled(item.moduleId)) return false;
      return true;
    });
  }, [user?.role, hasPermission, isModuleEnabled, modulesData]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permittedItems;
    return permittedItems.filter((item) =>
      `${item.label} ${item.group} ${item.keywords}`.toLowerCase().includes(q),
    );
  }, [permittedItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const selectItem = (item: PaletteItem) => {
    setOpen(false);
    navigate(item.path, item.state ? { state: item.state } : undefined);
  };

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleCommandPalette();
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing = target?.matches("input, textarea, select, [contenteditable='true']");
      if (event.key === "Escape") {
        setOpen(false);
        setSequence("");
        return;
      }
      if (open) return;
      if (event.key === "?" && !typing) {
        event.preventDefault();
        setOpen(true);
        return;
      }
      if (typing && event.key !== "/") return;
      if (event.key === "/") {
        event.preventDefault();
        const search = document.querySelector<HTMLInputElement>("input[aria-label*='search' i], input[placeholder*='search' i]");
        search?.focus();
        onFocusSearch?.();
        return;
      }
      if (event.key.toLowerCase() === "g") {
        setSequence("g");
        return;
      }
      if (sequence === "g" && event.key.toLowerCase() === "d") {
        navigate("/dashboard");
        setSequence("");
        return;
      }
      if (sequence === "g" && event.key.toLowerCase() === "s" && hasPermission("students:read")) {
        navigate("/students");
        setSequence("");
        return;
      }
      if (event.key.toLowerCase() === "n" && hasPermission("students:write")) {
        navigate("/students", { state: { openAdmission: true } });
        setSequence("");
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [hasPermission, navigate, onFocusSearch, open, sequence, setOpen, toggleCommandPalette]);

  const handlePaletteKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!filteredItems.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) selectItem(target);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shortcut-trigger focus-ring"
        aria-label="Open command palette and shortcuts"
      >
        <Command className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Ctrl K</span>
      </button>

      {open && (
        <div
          className="shortcut-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
        >
          <div className="shortcut-panel flex max-h-[82vh] flex-col">
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handlePaletteKeyDown}
                placeholder="Jump to any page, register, or quick action..."
                aria-label="Search commands and pages"
                className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="focus-ring rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Close command palette"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5">
              {filteredItems.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  No matching pages or actions for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <ul role="listbox" aria-label="Available destinations" className="space-y-1">
                  {filteredItems.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectItem(item)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                            active
                              ? "bg-primary-950 text-white shadow-sm"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              active ? "bg-primary-800 text-primary-200" : "bg-primary-50 text-primary-700"
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{item.label}</span>
                            <span className={`block text-[11px] ${active ? "text-primary-200" : "text-slate-400"}`}>
                              {item.group}
                            </span>
                          </span>
                          {item.shortcut && <kbd className={active ? "border-primary-700 bg-primary-900 text-primary-100" : ""}>{item.shortcut}</kbd>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-4 py-2.5 text-[11px] text-slate-500">
              <div className="flex items-center gap-3">
                <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
                <span><kbd>↵</kbd> Open</span>
                <span><kbd>Esc</kbd> Close</span>
              </div>
              <span><kbd>/</kbd> Focus page search</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
