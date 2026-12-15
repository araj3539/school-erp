import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, CalendarClock, ClipboardList, Download, Paperclip, Search } from "lucide-react";
import { loadPages } from "../lib/loadPages";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Input } from "../components/ui/Input";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  classifyHomeworkDueState,
  formatFileSize,
  summarizeHomework,
  type HomeworkDueState,
  type HomeworkItem,
} from "../components/homework/homeworkHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatDate, localCalendarDate } from "../utils";

export default function PortalHomeworkPage() {
  const { user } = useAuth();
  const addToast = useUIStore((state) => state.addToast);
  const isParent = user?.role === "parent";
  const today = useMemo(() => localCalendarDate(), []);

  const [search, setSearch] = useState("");
  const [dueFilter, setDueFilter] = useState<"all" | HomeworkDueState>("all");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal", "homework", user?.role],
    queryFn: ({ signal }) => loadPages("/homework", undefined, signal),
    enabled: Boolean(user),
  });

  const homework = useMemo(() => (data?.data ?? []) as HomeworkItem[], [data?.data]);
  const summary = useMemo(() => summarizeHomework(homework, today), [homework, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return homework.filter((item) => {
      const state = classifyHomeworkDueState(item.dueDate, today);
      if (dueFilter !== "all" && state !== dueFilter) return false;
      if (!q) return true;
      const subject = typeof item.subjectId === "object" ? item.subjectId?.name ?? "" : "";
      const cls = typeof item.classId === "object" ? item.classId?.displayName ?? "" : "";
      return `${item.title} ${item.description ?? ""} ${subject} ${cls}`.toLowerCase().includes(q);
    });
  }, [homework, search, dueFilter, today]);

  const openAttachment = async (homeworkId: string, attachmentId: string) => {
    try {
      const response = await api.get(`/homework/${homeworkId}/attachments/${attachmentId}/url`);
      window.open(response.data.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to open attachment."), "error");
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            {isParent ? "Family Learning" : "Learning Tracker"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Homework</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isParent
              ? "Homework currently assigned to your linked children with downloadable worksheets."
              : "Track class assignments, upcoming deadlines, and study attachments."}
          </p>
        </div>
        <Input
          aria-label="Search homework"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or subject..."
          className="w-full sm:w-64"
          leftIcon={<Search className="h-4 w-4" />}
        />
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Assignments", value: summary.total, icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
          { label: "Due Soon / Today", value: summary.urgentCount, icon: CalendarClock, tone: "bg-amber-50 text-amber-700" },
          { label: "Past Due", value: summary.overdue, icon: AlertTriangle, tone: "bg-rose-50 text-rose-700" },
          { label: "With Worksheets", value: summary.withAttachments, icon: Paperclip, tone: "bg-primary-50 text-primary-700" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950">
                  <SpringNumber value={value} />
                </p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter Chips & Cards */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-950">Assignments ({filtered.length})</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "due_today", "due_soon", "overdue", "upcoming"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setDueFilter(st)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
                  dueFilter === st
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {st.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-rose-700">Unable to load homework.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
              <p className="mt-3 font-semibold text-slate-900">No homework in this view</p>
              <p className="mt-1 text-sm text-slate-500">New assignments will appear here when published.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const state = classifyHomeworkDueState(item.dueDate, today);
                const subjectName = typeof item.subjectId === "object" ? item.subjectId?.name || "Subject" : "Subject";
                const className = typeof item.classId === "object" ? item.classId?.displayName || "Class" : "Class";
                const secName = typeof item.sectionId === "object" && item.sectionId?.name ? ` · Sec ${item.sectionId.name}` : " · All sections";
                return (
                  <article
                    key={item._id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 transition hover:border-slate-300 hover:bg-white sm:p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-950">{item.title}</h3>
                          <Badge
                            variant={
                              state === "overdue"
                                ? "danger"
                                : state === "due_today"
                                  ? "warning"
                                  : state === "due_soon"
                                    ? "info"
                                    : "success"
                            }
                            className="capitalize"
                          >
                            {state.replace(/_/g, " ")}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {subjectName} · {className}
                          {secName}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        Due {formatDate(item.dueDate)}
                      </span>
                    </div>
                    {item.description && (
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.description}</p>
                    )}
                    {(item.attachments ?? []).length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2" aria-label="Homework attachments">
                        {(item.attachments ?? []).map((file) => (
                          <Button
                            key={file._id}
                            size="sm"
                            variant="outline"
                            onClick={() => openAttachment(item._id, file._id)}
                            title={`Open ${file.name}`}
                          >
                            <Paperclip className="mr-1.5 h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                            <span>{file.name}</span>
                            {file.size ? (
                              <span className="ml-1.5 text-[10px] text-slate-400">({formatFileSize(file.size)})</span>
                            ) : null}
                            <Download className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
