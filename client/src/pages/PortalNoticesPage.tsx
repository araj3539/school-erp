import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, CalendarDays, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import api from "../lib/api";
import { cn, formatDate } from "../utils";
import { useAuth } from "../hooks";

const priorityVariant: Record<string, "danger" | "warning" | "info" | "secondary"> = {
  urgent: "danger",
  high: "warning",
  normal: "info",
  low: "secondary",
};

export default function PortalNoticesPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  const childId = params.get("childId") || "";
  const isParent = user?.role === "parent";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal-notices", user?.role, childId],
    queryFn: async () =>
      (await api.get(`/portal/notices${isParent && childId ? `?childId=${encodeURIComponent(childId)}` : ""}`)).data,
    enabled: Boolean(user),
  });

  const notices = useMemo(() => (data?.data ?? []) as any[], [data?.data]);
  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notices.filter((n) => {
      if (priorityFilter !== "all" && (n.priority || "normal") !== priorityFilter) return false;
      if (!q) return true;
      const body = n.content || n.message || "";
      return `${n.title} ${body} ${n.class || ""}`.toLowerCase().includes(q);
    });
  }, [notices, search, priorityFilter]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Notices are unavailable right now.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const students = data?.students || [];
  const selectedStudentId = data?.selectedStudentId || childId || (students.length === 1 ? students[0]?._id : "");

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">School Updates</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">Notices</h1>
          <p className="mt-1 text-sm text-slate-600">Current school, class, and section announcements relevant to you.</p>
        </div>
        <Input
          aria-label="Search notices"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notices..."
          className="w-full sm:w-64"
          leftIcon={<Search className="h-4 w-4" />}
        />
      </header>

      {isParent && students.length > 1 && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-bold text-slate-950">Show notices for</h2>
            <div className="w-full sm:w-72">
              <label className="sr-only" htmlFor="notices-child">
                Choose a child
              </label>
              <select
                id="notices-child"
                value={selectedStudentId}
                onChange={(e) => setParams(e.target.value ? { childId: e.target.value } : {})}
                className="input h-9 text-xs"
              >
                {students.map((student: any) => (
                  <option key={student._id} value={student._id}>
                    {student.firstName} {student.lastName} · {student.class}
                    {student.section ? ` · ${student.section}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Priority Filter Chips */}
      <div className="flex flex-wrap gap-1.5">
        {(["all", "urgent", "high", "normal", "low"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPriorityFilter(p)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
              priorityFilter === p
                ? "border-primary-600 bg-primary-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {p}
          </button>
        ))}
      </div>

      {filteredNotices.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Bell className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">No notices match your filter</p>
            <p className="mt-1 text-sm text-slate-500">New school announcements will appear here.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredNotices.map((notice: any) => (
            <Card key={notice._id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950">{notice.title}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        Published {formatDate(notice.publishAt)}
                      </span>
                      {notice.class && (
                        <Badge variant="secondary">
                          {notice.class}
                          {notice.section ? ` · Sec ${notice.section}` : ""}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Badge variant={priorityVariant[notice.priority] || "secondary"} className="capitalize">
                    {notice.priority || "normal"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {notice.content || notice.message || ""}
                </p>
                {notice.expiresAt && (
                  <p className="mt-4 text-xs text-slate-400">Available until {formatDate(notice.expiresAt)}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
