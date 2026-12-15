import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  Award,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  HeartHandshake,
  Megaphone,
  ShieldAlert,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  classifyPeriodState,
  computeAttendanceHealth,
  computeFeePaymentProgress,
} from "../components/portal/portalHelpers";
import { STATUS_META_MAP, type AttendanceStatus } from "../components/attendance/attendanceHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDate } from "../utils";

type ParentAction = { id: string; icon: typeof Calendar; title: string; detail: string; to?: string };

export default function ParentWorkspacePage() {
  const queryClient = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);
  const [params, setParams] = useSearchParams();
  const childId = params.get("childId") || undefined;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal", "parent", "workspace", childId],
    queryFn: async () =>
      (await api.get(`/portal/parent/workspace${childId ? `?childId=${encodeURIComponent(childId)}` : ""}`)).data,
  });

  const selectedChildId = data?.selectedChild?._id;

  const behaviourQuery = useQuery({
    queryKey: ["portal", "parent", "behaviour", selectedChildId],
    enabled: Boolean(selectedChildId),
    queryFn: async () => (await api.get(`/behaviour?studentId=${selectedChildId}&limit=10`)).data,
  });

  const acknowledgeMutation = useMutation({
    mutationFn: async (behaviourId: string) => (await api.post(`/behaviour/${behaviourId}/acknowledge`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["portal", "parent", "behaviour"] });
      addToast("Behaviour note acknowledged.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to acknowledge record."), "error"),
  });

  const behaviourRecords = useMemo(
    () => (Array.isArray(behaviourQuery.data) ? behaviourQuery.data : []) as any[],
    [behaviourQuery.data],
  );
  const unacknowledgedBehaviour = useMemo(
    () => behaviourRecords.filter((item) => !item.parentAcknowledgedAt),
    [behaviourRecords],
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Unable to load your child’s school information.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const children = data?.children ?? [];
  const child = data?.selectedChild;
  if (!child) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <HeartHandshake className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-slate-900">No linked children</p>
          <p className="mt-1 text-sm text-slate-500">No active student is currently linked to your account.</p>
        </CardContent>
      </Card>
    );
  }

  const summary = data.summary;
  const actions = buildParentActions(data);
  const feeProgress = computeFeePaymentProgress(summary.fee.totalDue, summary.fee.paid);
  const attendanceHealth = computeAttendanceHealth(
    summary.attendanceTotal > 0 ? summary.attendanceRate : null,
  );
  const childQuery = `?childId=${encodeURIComponent(child._id)}`;
  const quickLinks = [
    { label: "Attendance", to: `/portal-attendance${childQuery}`, icon: CalendarCheck2 },
    { label: "Homework", to: "/homework", icon: ClipboardList },
    { label: "Results", to: `/portal-results${childQuery}`, icon: Award },
    { label: "Fees & UPI", to: `/portal-fees${childQuery}`, icon: CreditCard },
    { label: "Timetable", to: `/portal-timetable${childQuery}`, icon: CalendarClock },
    { label: "Notices", to: `/portal-notices${childQuery}`, icon: Megaphone },
  ];

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Family Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-primary-950 p-6 text-white sm:p-8"
      >
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-20 h-48 w-48 rounded-full bg-indigo-500/20 blur-[70px]"
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
                <span className="telemetry-dot" />
                Family Hub
              </span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300/90">
                {data.academicYear?.name || "Current academic year"}
              </span>
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 shrink-0 text-cyan-300" aria-hidden="true" />
              <span>
                Stay close to{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  {child.firstName}’s
                </span>{" "}
                school day.
              </span>
            </h1>
            <p className="mt-1.5 max-w-xl font-mono text-xs text-slate-300">
              {child.firstName} {child.lastName} · {child.classId?.displayName || "Class not assigned"}
              {child.sectionId?.name ? ` · Section ${child.sectionId.name}` : ""}
              {child.admissionNo ? ` · ${child.admissionNo}` : ""}
            </p>
          </div>
          {child._id && (
            <Link
              to={`/students/${child._id}`}
              className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20"
            >
              <UserRound className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              View Student Profile
            </Link>
          )}
        </div>

        {/* Quick Links carrying selected childId */}
        <div className="relative z-10 mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {quickLinks.map(({ label, to, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="group flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-cyan-300/40 hover:bg-white/15 hover:text-white"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </motion.section>

      {/* Multi-child Switcher */}
      {children.length > 1 && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-950">Switch Linked Child ({children.length})</h2>
              <p className="text-xs text-slate-500">All KPIs and quick links below update immediately.</p>
            </div>
            <div className="w-full sm:w-64">
              <label className="sr-only" htmlFor="child-selector">
                Choose a child
              </label>
              <select
                id="child-selector"
                value={child._id}
                onChange={(e) => setParams(e.target.value ? { childId: e.target.value } : {})}
                className="input h-9 text-xs"
              >
                {children.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.firstName} {item.lastName} · {item.classId?.displayName || "Class not assigned"}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {children.map((item: any) => {
                const active = item._id === child._id;
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => setParams({ childId: item._id })}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                      active
                        ? "border-primary-500 bg-primary-50/70 ring-1 ring-primary-500/40"
                        : "border-slate-200/80 bg-white/80 hover:border-primary-400/50 hover:bg-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                        active
                          ? "bg-gradient-to-br from-primary-500 to-cyan-500 text-white"
                          : "bg-slate-100 text-slate-700",
                      )}
                    >
                      {item.firstName?.charAt(0)}
                      {item.lastName?.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {item.firstName} {item.lastName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {item.classId?.displayName || "Class"}
                        {item.sectionId?.name ? ` · ${item.sectionId.name}` : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Spotlight KPI Deck with Staggered Reveal */}
      <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Attendance</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.attendanceRate} formatter={(v) => `${Math.round(v)}%`} />
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <Badge variant={attendanceHealth.variant}>{attendanceHealth.label}</Badge>
                  <span className="font-mono text-xs text-slate-500">
                    {summary.attendancePresent}/{summary.attendanceTotal}d
                  </span>
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <Calendar className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Fee Balance</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={Number(summary.fee.balance || 0)} formatter={(v) => formatCurrency(Math.round(v))} />
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {summary.fee.overdue ? (
                    <span className="font-semibold text-rose-700">{formatCurrency(summary.fee.overdue)} overdue</span>
                  ) : (
                    `${feeProgress.percentPaid}% paid`
                  )}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600">
                <CreditCard className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Homework</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={data.upcomingHomework?.length ?? 0} />
                </p>
                <p className="mt-1.5 text-xs text-slate-500">Due in next 14 days</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <ClipboardList className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Exams</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={data.upcomingExams?.length ?? 0} />
                </p>
                <p className="mt-1.5 text-xs text-slate-500">Published assessments</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <GraduationCap className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Parent Action Center */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-primary-700">Parent Action Center</p>
            <h2 className="font-display mt-0.5 text-lg font-bold text-slate-950">What needs your attention</h2>
          </div>
          <Badge variant={actions.length ? "warning" : "success"}>
            {actions.length ? `${actions.length} item${actions.length > 1 ? "s" : ""}` : "All clear"}
          </Badge>
        </CardHeader>
        <CardContent>
          {actions.length ? (
            <StaggerGroup className="grid gap-3 md:grid-cols-2">
              {actions.map((action) => (
                <StaggerItem key={action.id}>
                  <SpotlightCard
                    className={cn(
                      "h-full p-4",
                      action.id === "fee-overdue" && "border-rose-400/45 bg-rose-500/10",
                    )}
                  >
                    <div className="flex gap-3">
                      <action.icon
                        className={cn(
                          "mt-0.5 h-5 w-5 shrink-0",
                          action.id === "fee-overdue" ? "text-rose-600" : "text-primary-600",
                        )}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900">{action.title}</p>
                        <p className="mt-1 text-xs leading-5 text-slate-600">{action.detail}</p>
                        {action.to && (
                          <Link
                            className="mt-2.5 inline-flex items-center gap-1 font-mono text-xs font-bold text-primary-700 hover:underline"
                            to={action.to.startsWith("/portal-") ? `${action.to}${childQuery}` : action.to}
                          >
                            Open <ArrowRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </SpotlightCard>
                </StaggerItem>
              ))}
            </StaggerGroup>
          ) : (
            <div className="flex items-center gap-3 py-4 text-sm text-slate-600">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span>Nothing currently requires your attention for {child.firstName}.</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Behaviour Notes Requiring Parent Acknowledgment */}
      {behaviourRecords.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Behaviour &amp; Commendation Notes</h2>
                <p className="text-xs text-slate-500">
                  {unacknowledgedBehaviour.length
                    ? `${unacknowledgedBehaviour.length} note(s) awaiting your acknowledgment`
                    : "All school behaviour notes acknowledged"}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {behaviourRecords.slice(0, 4).map((rec: any) => (
              <div
                key={rec._id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={rec.kind === "recognition" ? "success" : "danger"} className="capitalize">
                      {rec.kind}
                    </Badge>
                    <span className="text-sm font-bold text-slate-900">{rec.category}</span>
                    <span className="font-mono text-xs text-slate-400">{formatDate(rec.occurredAt)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{rec.description}</p>
                </div>
                {rec.parentAcknowledgedAt ? (
                  <Badge variant="info">Acknowledged</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={acknowledgeMutation.isPending}
                    onClick={() => acknowledgeMutation.mutate(rec._id)}
                  >
                    Acknowledge
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recent Attendance Strip */}
      {(data.attendance ?? []).length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">Recent Attendance Strip</h2>
              <p className="text-xs text-slate-500">Last 10 recorded days for {child.firstName}</p>
            </div>
            <Link to={`/portal-attendance${childQuery}`} className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
              Full log →
            </Link>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {(data.attendance ?? []).slice(0, 10).map((row: any) => {
                const status = (row.records?.[0]?.status ?? "present") as AttendanceStatus;
                const meta = STATUS_META_MAP[status];
                return (
                  <div
                    key={row._id}
                    className="flex min-w-[68px] flex-col items-center rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-2"
                  >
                    <span className="font-mono text-[10px] font-medium text-slate-400">
                      {new Date(row.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                    <span
                      className={cn(
                        "mt-1 inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[10px] font-bold",
                        meta?.cellClass ?? "border-slate-200 bg-slate-100 text-slate-700",
                      )}
                    >
                      {meta?.short ?? "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4-Panel Details Grid with Staggered Reveal */}
      <StaggerGroup className="grid gap-6 lg:grid-cols-2">
        <StaggerItem>
          <Section icon={Calendar} title="Today’s timetable" empty="No classes scheduled today.">
            {data.todayClasses?.map((item: any) => {
              const live = classifyPeriodState(item.startTime, item.endTime);
              return (
                <Row
                  key={item._id}
                  title={item.subjectId?.name || "Class"}
                  badge={live === "current" ? "Live" : undefined}
                  detail={`${item.startTime || ""}${item.endTime ? `–${item.endTime}` : ""}`}
                />
              );
            })}
          </Section>
        </StaggerItem>
        <StaggerItem>
          <Section icon={ClipboardList} title="Upcoming homework" empty="No homework due soon.">
            {data.upcomingHomework?.map((item: any) => (
              <Row
                key={item._id}
                title={item.title}
                detail={item.dueDate ? formatDate(item.dueDate) : "No due date"}
              />
            ))}
          </Section>
        </StaggerItem>
        <StaggerItem>
          <Section icon={GraduationCap} title="Exams" empty="No upcoming published exams.">
            {data.upcomingExams?.map((item: any) => (
              <Row
                key={item._id}
                title={item.name}
                detail={item.startDate ? formatDate(item.startDate) : "Date pending"}
              />
            ))}
          </Section>
        </StaggerItem>
        <StaggerItem>
          <Section icon={Megaphone} title="Notices" empty="No current notices.">
            {data.notices?.map((item: any) => (
              <Row
                key={item._id}
                title={item.title}
                badge={item.priority === "urgent" || item.priority === "high" ? item.priority : undefined}
                detail={item.publishAt ? formatDate(item.publishAt) : ""}
              />
            ))}
          </Section>
        </StaggerItem>
      </StaggerGroup>
    </div>
  );
}

export function buildParentActions(data: any): ParentAction[] {
  const actions: ParentAction[] = [];
  const childName = data.selectedChild?.firstName || "your child";
  const overdue = Number(data.summary?.fee?.overdue || 0);
  if (overdue > 0) {
    actions.push({
      id: "fee-overdue",
      icon: CreditCard,
      title: "Overdue fee balance",
      detail: `₹${overdue} is overdue for ${childName}.`,
      to: "/portal-fees",
    });
  }
  for (const item of (data.upcomingHomework ?? []).slice(0, 3)) {
    actions.push({
      id: `homework-${item._id}`,
      icon: ClipboardList,
      title: `Review homework: ${item.title}`,
      detail: item.dueDate ? `Due ${new Date(item.dueDate).toLocaleDateString()}.` : "Due date not set.",
    });
  }
  for (const item of (data.upcomingExams ?? []).slice(0, 2)) {
    actions.push({
      id: `exam-${item._id}`,
      icon: GraduationCap,
      title: `Prepare for ${item.name}`,
      detail: item.startDate ? `Starts ${new Date(item.startDate).toLocaleDateString()}.` : "Date pending.",
    });
  }
  for (const item of (data.notices ?? [])
    .filter((notice: any) => notice.priority === "high" || notice.priority === "urgent")
    .slice(0, 2)) {
    actions.push({
      id: `notice-${item._id}`,
      icon: Megaphone,
      title: `Read important notice: ${item.title}`,
      detail: "Please review the school communication.",
      to: "/portal-notices",
    });
  }
  return actions.slice(0, 6);
}

function Section({ icon: Icon, title, empty, children }: any) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary-600" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-950">{title}</h2>
        </div>
      </CardHeader>
      <CardContent>
        {children?.length ? (
          <div className="divide-y divide-slate-100">{children}</div>
        ) : (
          <p className="py-6 text-sm text-slate-500">{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ title, detail, badge }: { title: string; detail: string; badge?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="flex min-w-0 items-center gap-2">
        <p className="min-w-0 truncate text-sm font-semibold text-slate-800">{title}</p>
        {badge && (
          <Badge variant={badge === "urgent" ? "danger" : badge === "Live" ? "success" : "warning"} className="capitalize">
            {badge}
          </Badge>
        )}
      </div>
      <span className="shrink-0 font-mono text-xs font-medium text-slate-500">{detail}</span>
    </div>
  );
}
