import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Plus,
  Send,
  Users,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { SpringNumber } from "../components/motion/SpringNumber";
import api, { getApiErrorMessage } from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, formatDate, localCalendarDate } from "../utils";

interface PTMAppointment {
  _id: string;
  studentId: string;
  teacherId: string;
  parentId: string;
  startAt: string;
  endAt: string;
  status: "booked" | "checked_in" | "completed" | "cancelled";
  notes?: string;
}

interface PTMSessionRow {
  _id: string;
  title: string;
  date: string;
  startAt: string;
  endAt: string;
  slotMinutes: number;
  status: "draft" | "open" | "closed" | "cancelled";
  classIds: Array<{ _id: string; name?: string; displayName?: string }>;
  teacherIds: Array<{ _id: string; firstName?: string; lastName?: string; employeeId?: string }>;
  appointments: PTMAppointment[];
}

const SLOT_OPTIONS = [10, 15, 20, 30, 45];

function sessionBadge(status: PTMSessionRow["status"]) {
  if (status === "open") return "success" as const;
  if (status === "draft") return "warning" as const;
  if (status === "cancelled") return "danger" as const;
  return "secondary" as const;
}

function appointmentBadge(status: PTMAppointment["status"]) {
  if (status === "completed") return "success" as const;
  if (status === "checked_in") return "info" as const;
  if (status === "cancelled") return "danger" as const;
  return "warning" as const;
}

export default function PTMManagementPage() {
  const queryClient = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [title, setTitle] = useState("Parent-Teacher Meeting");
  const [date, setDate] = useState(localCalendarDate());
  const [start, setStart] = useState("09:30");
  const [end, setEnd] = useState("13:30");
  const [slotMinutes, setSlotMinutes] = useState(15);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [teacherIds, setTeacherIds] = useState<string[]>([]);

  // Active session detail / appointments modal
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<PTMAppointment | null>(null);
  const [appointmentNotes, setAppointmentNotes] = useState("");
  const [appointmentStatus, setAppointmentStatus] = useState<PTMAppointment["status"]>("completed");

  const sessionsQuery = useQuery({
    queryKey: ["ptm", "sessions"],
    queryFn: async () => (await api.get("/ptm")).data as PTMSessionRow[],
  });

  const classesQuery = useQuery({
    queryKey: ["ptm", "classes"],
    queryFn: async () => (await api.get("/academics/classes?limit=200")).data,
  });

  const teachersQuery = useQuery({
    queryKey: ["ptm", "teachers"],
    queryFn: async () => (await api.get("/teachers?status=active&limit=200")).data,
  });

  const sessions = sessionsQuery.data ?? [];
  const classes = (classesQuery.data?.data ?? classesQuery.data ?? []) as Array<{
    _id: string;
    name?: string;
    displayName?: string;
  }>;
  const teachers = (teachersQuery.data?.data ?? teachersQuery.data ?? []) as Array<{
    _id: string;
    firstName: string;
    lastName: string;
    employeeId?: string;
  }>;

  const selectedSession = useMemo(
    () => sessions.find((s) => s._id === selectedSessionId) ?? null,
    [sessions, selectedSessionId],
  );

  const filteredSessions = useMemo(
    () => (statusFilter === "all" ? sessions : sessions.filter((s) => s.status === statusFilter)),
    [sessions, statusFilter],
  );

  const stats = useMemo(() => {
    const total = sessions.length;
    const open = sessions.filter((s) => s.status === "open").length;
    const draft = sessions.filter((s) => s.status === "draft").length;
    const appointments = sessions.reduce(
      (sum, s) => sum + (s.appointments?.filter((a) => a.status !== "cancelled").length ?? 0),
      0,
    );
    return { total, open, draft, appointments };
  }, [sessions]);

  const estimatedSlotsPerTeacher = useMemo(() => {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (!Number.isFinite(diff) || diff <= 0) return 0;
    return Math.floor(diff / slotMinutes);
  }, [start, end, slotMinutes]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const toIso = (timeStr: string) => new Date(`${date}T${timeStr}:00`).toISOString();
      return (
        await api.post("/ptm", {
          title: title.trim(),
          date: toIso("00:00"),
          startAt: toIso(start),
          endAt: toIso(end),
          classIds,
          teacherIds,
          slotMinutes,
        })
      ).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ptm"] });
      setCreateOpen(false);
      setClassIds([]);
      setTeacherIds([]);
      addToast("PTM session created in draft mode.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create PTM session."), "error"),
  });

  const openMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/ptm/${id}/open`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ptm"] });
      addToast("PTM session is now open for parent bookings.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to open PTM session."), "error"),
  });

  const updateApptMutation = useMutation({
    mutationFn: async ({
      sessionId,
      appointmentId,
      payload,
    }: {
      sessionId: string;
      appointmentId: string;
      payload: Record<string, unknown>;
    }) => (await api.patch(`/ptm/${sessionId}/appointments/${appointmentId}`, payload)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ptm"] });
      setEditingAppointment(null);
      addToast("Appointment updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update appointment."), "error"),
  });

  const cancelApptMutation = useMutation({
    mutationFn: async ({ sessionId, appointmentId }: { sessionId: string; appointmentId: string }) =>
      (await api.post(`/ptm/${sessionId}/appointments/${appointmentId}/cancel`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ptm"] });
      addToast("Appointment cancelled.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to cancel appointment."), "error"),
  });

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const teacherNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of teachers) map.set(t._id, `${t.firstName} ${t.lastName}`);
    return map;
  }, [teachers]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Parent Engagement · PTM Scheduler</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">PTM Management</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Schedule parent-teacher conferences with automatic slot capacity, open parent booking windows, and manage
            live check-ins.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          New PTM Session
        </Button>
      </header>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Sessions", value: stats.total, note: "All scheduled PTMs", icon: CalendarClock, tone: "bg-slate-100 text-slate-700" },
          { label: "Open Bookings", value: stats.open, note: "Live for parents", icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700" },
          { label: "Drafts", value: stats.draft, note: "Pending publication", icon: Clock, tone: "bg-amber-50 text-amber-700" },
          { label: "Active Bookings", value: stats.appointments, note: "Confirmed slots", icon: Users, tone: "bg-primary-50 text-primary-700" },
        ].map(({ label, value, note, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950">
                  <SpringNumber value={value} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{note}</p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {(["all", "draft", "open", "closed", "cancelled"] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
              statusFilter === status
                ? "border-primary-600 bg-primary-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {status}
          </button>
        ))}
      </div>

      {/* Sessions List */}
      {sessionsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : !filteredSessions.length ? (
        <Card>
          <CardContent className="py-16 text-center">
            <HeartHandshake className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-slate-900">No PTM sessions scheduled</p>
            <p className="mt-1 text-sm text-slate-500">Create a PTM session to invite parents to book teacher slots.</p>
            <Button className="mt-4" size="sm" onClick={() => setCreateOpen(true)}>
              Create First Session
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredSessions.map((session) => {
            const activeBookings = (session.appointments ?? []).filter((a) => a.status !== "cancelled").length;
            return (
              <Card key={session._id} className="flex flex-col">
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-base font-bold text-slate-950">{session.title}</h2>
                      <Badge variant={sessionBadge(session.status)}>{session.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(session.date)} ·{" "}
                      {new Date(session.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                      {new Date(session.endAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ·{" "}
                      {session.slotMinutes}m slots
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {session.status === "draft" && (
                      <Button
                        size="sm"
                        loading={openMutation.isPending}
                        onClick={() => openMutation.mutate(session._id)}
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        Open
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedSessionId(session._id)}
                    >
                      Bookings ({activeBookings})
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Participating Classes ({session.classIds?.length ?? 0})
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(session.classIds ?? []).slice(0, 8).map((c: any) => (
                        <Badge key={c._id || c} variant="secondary">
                          {c.displayName || c.name || "Class"}
                        </Badge>
                      ))}
                      {(session.classIds?.length ?? 0) > 8 && (
                        <Badge variant="default">+{(session.classIds?.length ?? 0) - 8} more</Badge>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Faculty ({session.teacherIds?.length ?? 0})
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(session.teacherIds ?? []).slice(0, 6).map((t: any) => (
                        <Badge key={t._id || t} variant="info">
                          {t.firstName ? `${t.firstName} ${t.lastName ?? ""}` : "Teacher"}
                        </Badge>
                      ))}
                      {(session.teacherIds?.length ?? 0) > 6 && (
                        <Badge variant="default">+{(session.teacherIds?.length ?? 0) - 6} more</Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Create PTM Session */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create PTM Session" size="lg">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Session Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Term 1 Parent-Teacher Conference"
            />
            <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input label="Start Time" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input label="End Time" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Slot Duration</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SLOT_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setSlotMinutes(mins)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-bold transition",
                      slotMinutes === mins
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100",
                    )}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-500">Estimated Capacity</p>
              <p className="text-lg font-extrabold text-primary-700">
                {estimatedSlotsPerTeacher * Math.max(1, teacherIds.length)} total slots
              </p>
              <p className="text-[11px] text-slate-500">{estimatedSlotsPerTeacher} slots per teacher</p>
            </div>
          </div>

          {/* Multi-select Classes */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">Participating Classes ({classIds.length})</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setClassIds(classIds.length === classes.length ? [] : classes.map((c) => c._id))
                }
              >
                {classIds.length === classes.length ? "Clear All" : "Select All"}
              </Button>
            </div>
            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {classes.map((c) => {
                const selected = classIds.includes(c._id);
                return (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => toggleId(classIds, c._id, setClassIds)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                      selected
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {c.displayName || c.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-select Teachers */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">Participating Teachers ({teacherIds.length})</p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setTeacherIds(teacherIds.length === teachers.length ? [] : teachers.map((t) => t._id))
                }
              >
                {teacherIds.length === teachers.length ? "Clear All" : "Select All"}
              </Button>
            </div>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {teachers.map((t) => {
                const selected = teacherIds.includes(t._id);
                return (
                  <button
                    key={t._id}
                    type="button"
                    onClick={() => toggleId(teacherIds, t._id, setTeacherIds)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                      selected
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {t.firstName} {t.lastName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={!title.trim() || !classIds.length || !teacherIds.length || estimatedSlotsPerTeacher <= 0}
              onClick={() => createMutation.mutate()}
            >
              Create PTM Session
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Session Appointments Desk */}
      <Modal
        isOpen={selectedSession !== null}
        onClose={() => {
          setSelectedSessionId(null);
          setEditingAppointment(null);
        }}
        title={selectedSession ? `${selectedSession.title} — Appointments` : "Appointments"}
        size="lg"
      >
        {selectedSession && (
          <div className="space-y-4">
            {!selectedSession.appointments?.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
                No parent bookings recorded for this session yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedSession.appointments.map((appt) => (
                  <div
                    key={appt._id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-950">
                          {new Date(appt.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {new Date(appt.endAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <Badge variant={appointmentBadge(appt.status)}>{appt.status.replace(/_/g, " ")}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Teacher: {teacherNameMap.get(String(appt.teacherId)) || String(appt.teacherId)}
                      </p>
                      {appt.notes && <p className="mt-1 text-xs text-slate-500">Notes: {appt.notes}</p>}
                    </div>

                    {appt.status !== "cancelled" && (
                      <div className="flex flex-wrap gap-1.5">
                        {appt.status === "booked" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateApptMutation.mutate({
                                sessionId: selectedSession._id,
                                appointmentId: appt._id,
                                payload: { status: "checked_in" },
                              })
                            }
                          >
                            Check In
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingAppointment(appt);
                            setAppointmentNotes(appt.notes ?? "");
                            setAppointmentStatus(appt.status === "booked" ? "completed" : appt.status);
                          }}
                        >
                          Notes / Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            cancelApptMutation.mutate({
                              sessionId: selectedSession._id,
                              appointmentId: appt._id,
                            })
                          }
                        >
                          <XCircle className="h-4 w-4 text-rose-600" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {editingAppointment && (
              <div className="space-y-3 rounded-2xl border border-primary-200 bg-primary-50/40 p-4">
                <p className="text-sm font-bold text-slate-950">Update Meeting Outcome & Notes</p>
                <Select
                  label="Status"
                  value={appointmentStatus}
                  onChange={(e) => setAppointmentStatus(e.target.value as PTMAppointment["status"])}
                >
                  <option value="checked_in">Checked In</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
                <textarea
                  rows={3}
                  value={appointmentNotes}
                  onChange={(e) => setAppointmentNotes(e.target.value)}
                  placeholder="Summary of parent discussion and follow-up commitments..."
                  className="input h-auto py-2.5"
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setEditingAppointment(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    loading={updateApptMutation.isPending}
                    onClick={() =>
                      updateApptMutation.mutate({
                        sessionId: selectedSession._id,
                        appointmentId: editingAppointment._id,
                        payload: { status: appointmentStatus, notes: appointmentNotes.trim() },
                      })
                    }
                  >
                    Save Outcome
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
