import { Fragment, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ChevronRight, History, KeyRound, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import api from "../../lib/api";
import { useAuth } from "../../hooks";
import { formatDateTime } from "../../utils";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader } from "../ui/Card";
import { Input } from "../ui/Input";

interface AuditLogEntry {
  _id: string;
  action: string;
  entity: string;
  entityId: string;
  actorType?: string;
  userId?: string | { email?: string; role?: string };
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  createdAt: string;
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string().min(8, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

type PasswordForm = z.infer<typeof passwordSchema>;

const ENTITY_OPTIONS = [
  "",
  "School",
  "AcademicYear",
  "AcademicCalendarEvent",
  "User",
  "Student",
  "Fee",
  "Payment",
  "Exam",
];

function getApiError(error: unknown): string {
  const err = error as { response?: { data?: { message?: string; error?: string } }; message?: string } | undefined;
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || "Something went wrong.";
}

export function AuditLogPanel({ onNotice }: { onNotice?: (msg: string) => void }) {
  const { hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const canReadAudit = hasPermission("audit:read");

  const [entityFilter, setEntityFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const logsQuery = useQuery({
    queryKey: ["auditLogs", page, entityFilter, startDate, endDate],
    enabled: canReadAudit,
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: 15 };
      if (entityFilter) params.entity = entityFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      return (await api.get("/audit-logs", { params })).data as {
        logs: AuditLogEntry[];
        total: number;
        page: number;
        limit: number;
      };
    },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const passwordMutation = useMutation({
    mutationFn: async (values: PasswordForm) =>
      (await api.put("/auth/change-password", {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      })).data,
    onSuccess: async () => {
      passwordForm.reset();
      onNotice?.("Password changed. Please sign in with your new password.");
      await logout();
      navigate("/login", { replace: true });
    },
  });

  const logs = logsQuery.data?.logs || [];
  const total = logsQuery.data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.45fr)]">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Account password</h2>
              <p className="text-sm text-slate-500">Update your password and rotate active sessions.</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={passwordForm.handleSubmit((data) => passwordMutation.mutate(data))} className="space-y-4">
            <Input
              label="Current password"
              type="password"
              leftIcon={<Lock className="h-4 w-4" />}
              {...passwordForm.register("currentPassword")}
              error={passwordForm.formState.errors.currentPassword?.message}
            />
            <Input
              label="New password"
              type="password"
              leftIcon={<KeyRound className="h-4 w-4" />}
              {...passwordForm.register("newPassword")}
              error={passwordForm.formState.errors.newPassword?.message}
            />
            <Input
              label="Confirm new password"
              type="password"
              leftIcon={<KeyRound className="h-4 w-4" />}
              {...passwordForm.register("confirmPassword")}
              error={passwordForm.formState.errors.confirmPassword?.message}
            />
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Changing your password clears active session cookies and returns you to the sign-in screen.
            </p>
            {passwordMutation.isError && (
              <p className="text-sm text-red-600" role="alert">
                {getApiError(passwordMutation.error)}
              </p>
            )}
            <Button type="submit" disabled={passwordMutation.isPending} className="w-full">
              {passwordMutation.isPending ? "Updating password…" : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <History className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">School audit trail</h2>
                <p className="text-sm text-slate-500">Immutable change history across settings, users, and records.</p>
              </div>
            </div>
            {canReadAudit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => logsQuery.refetch()}
                disabled={logsQuery.isFetching}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${logsQuery.isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!canReadAudit ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Audit log inspection requires audit read permissions.
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  aria-label="Filter logs by entity"
                  value={entityFilter}
                  onChange={(e) => {
                    setEntityFilter(e.target.value);
                    setPage(1);
                  }}
                  className="input h-9 py-1 text-sm"
                >
                  {ENTITY_OPTIONS.map((ent) => (
                    <option key={ent || "all"} value={ent}>
                      {ent || "All entities"}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Audit logs from date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="input h-9 py-1 text-sm"
                />
                <input
                  type="date"
                  aria-label="Audit logs to date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="input h-9 py-1 text-sm"
                />
              </div>

              {logsQuery.isLoading ? (
                <p role="status" className="py-8 text-center text-sm text-slate-500">
                  Loading audit logs…
                </p>
              ) : logsQuery.isError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
                  {getApiError(logsQuery.error)}
                </div>
              ) : logs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No audit events found for the selected filters.
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Action</th>
                        <th className="px-4 py-2.5">Entity</th>
                        <th className="px-4 py-2.5">Actor</th>
                        <th className="px-4 py-2.5">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((entry) => {
                        const isOpen = expandedId === entry._id;
                        const actorLabel =
                          typeof entry.userId === "object" && entry.userId?.email
                            ? entry.userId.email
                            : entry.actorType === "system"
                              ? "System"
                              : String(entry.userId || "User");
                        const hasDiff = Boolean(entry.before || entry.after);

                        return (
                          <Fragment key={entry._id}>
                            <tr className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  {hasDiff ? (
                                    <button
                                      type="button"
                                      aria-expanded={isOpen}
                                      aria-label={`Inspect ${entry.action} payload`}
                                      onClick={() => setExpandedId(isOpen ? null : entry._id)}
                                      className="rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                                    >
                                      {isOpen ? (
                                        <ChevronDown className="h-4 w-4" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="inline-block w-5" />
                                  )}
                                  <Badge variant="default">{entry.action}</Badge>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-800">{entry.entity}</td>
                              <td className="px-4 py-3 text-slate-600">{actorLabel}</td>
                              <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(entry.createdAt)}</td>
                            </tr>
                            {isOpen && (
                              <tr className="bg-slate-50/90">
                                <td colSpan={4} className="px-4 py-3">
                                  <div className="grid gap-3 md:grid-cols-2">
                                    {entry.before && (
                                      <div>
                                        <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Before</p>
                                        <pre className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
                                          {JSON.stringify(entry.before, null, 2)}
                                        </pre>
                                      </div>
                                    )}
                                    {entry.after && (
                                      <div>
                                        <p className="mb-1 text-xs font-semibold uppercase text-slate-500">After</p>
                                        <pre className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
                                          {JSON.stringify(entry.after, null, 2)}
                                        </pre>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-1">
                  <p className="text-xs text-slate-500">
                    Page {page} of {totalPages} ({total} total)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
