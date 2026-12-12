import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import api from "../../lib/api";
import { useAuth } from "../../hooks";
import { cn, formatDate, localCalendarDate } from "../../utils";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader } from "../ui/Card";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import {
  AcademicCalendarEventItem,
  buildCalendarMonthGrid,
  CALENDAR_EVENT_META,
  CalendarEventType,
  eventOverlapsDate,
  normalizeDateKey,
} from "./calendarHelpers";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const eventSchema = z
  .object({
    academicYearId: z.string().min(1, "Select an academic year"),
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
    type: z.enum(["holiday", "working_day", "exam", "event", "closure"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date is required"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid end date is required"),
    allDay: z.boolean().default(true),
    description: z.string().trim().max(1000).optional(),
    appliesTo: z.enum(["school", "class", "section"]).default("school"),
    classId: z.string().optional(),
    sectionId: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.endDate < val.startDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date must be on or after start date" });
    }
    if (val.appliesTo === "class" && !val.classId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["classId"], message: "Select a class" });
    }
    if (val.appliesTo === "section") {
      if (!val.classId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["classId"], message: "Select a class" });
      if (!val.sectionId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sectionId"], message: "Select a section" });
    }
  });

type EventFormValues = z.infer<typeof eventSchema>;

function getApiError(error: unknown): string {
  const err = error as { response?: { data?: { message?: string; error?: string } }; message?: string } | undefined;
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || "Something went wrong.";
}

interface AcademicCalendarPanelProps {
  defaultAcademicYearId?: string;
  onNotice?: (message: string) => void;
}

export function AcademicCalendarPanel({ defaultAcademicYearId, onNotice }: AcademicCalendarPanelProps) {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("school:write");
  const canReadClasses = hasPermission("classes:read");

  const todayIso = useMemo(() => localCalendarDate(), []);
  const initialDate = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [selectedYearFilter, setSelectedYearFilter] = useState(defaultAcademicYearId || "");
  const [typeFilter, setTypeFilter] = useState<"" | CalendarEventType>("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicCalendarEventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcademicCalendarEventItem | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const yearsQuery = useQuery({
    queryKey: ["academicYears"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });
  const academicYears: Array<{ _id: string; name: string; isCurrent?: boolean }> = yearsQuery.data?.data || [];

  useEffect(() => {
    if (!selectedYearFilter && academicYears.length > 0) {
      const current = academicYears.find((item) => item.isCurrent) || academicYears[0];
      if (current?._id) setSelectedYearFilter(current._id);
    }
  }, [academicYears, selectedYearFilter]);

  const calendarQuery = useQuery({
    queryKey: ["academicCalendar", selectedYearFilter, typeFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (selectedYearFilter) params.academicYearId = selectedYearFilter;
      if (typeFilter) params.type = typeFilter;
      const response = await api.get("/calendar", { params });
      return (Array.isArray(response.data) ? response.data : response.data?.data || []) as AcademicCalendarEventItem[];
    },
  });

  const classesQuery = useQuery({
    queryKey: ["calendarClasses"],
    enabled: canWrite && canReadClasses,
    queryFn: async () => (await api.get("/academics/classes", { params: { limit: 100 } })).data,
  });

  const sectionsQuery = useQuery({
    queryKey: ["calendarSections"],
    enabled: canWrite && canReadClasses,
    queryFn: async () => (await api.get("/academics/sections")).data,
  });

  const classesList: Array<{ _id: string; name: string }> = classesQuery.data?.data || classesQuery.data || [];
  const sectionsList: Array<{ _id: string; name: string; classId?: string | { _id: string } }> =
    sectionsQuery.data?.data || sectionsQuery.data || [];

  const events = calendarQuery.data || [];

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      academicYearId: "",
      title: "",
      type: "event",
      startDate: todayIso,
      endDate: todayIso,
      allDay: true,
      description: "",
      appliesTo: "school",
      classId: "",
      sectionId: "",
    },
  });

  const watchedAppliesTo = form.watch("appliesTo");
  const watchedClassId = form.watch("classId");

  const availableSections = useMemo(
    () =>
      sectionsList.filter((sec) => {
        const cid = typeof sec.classId === "string" ? sec.classId : sec.classId?._id;
        return !watchedClassId || cid === watchedClassId;
      }),
    [sectionsList, watchedClassId],
  );

  const saveMutation = useMutation({
    mutationFn: async (values: EventFormValues) => {
      const payload = {
        academicYearId: values.academicYearId,
        title: values.title.trim(),
        type: values.type,
        startDate: values.startDate,
        endDate: values.endDate,
        allDay: values.allDay,
        description: values.description?.trim() || undefined,
        appliesTo: values.appliesTo,
        classId: values.appliesTo === "school" ? undefined : values.classId || undefined,
        sectionId: values.appliesTo === "section" ? values.sectionId || undefined : undefined,
      };
      if (editingEvent) {
        return (await api.patch(`/calendar/${editingEvent._id}`, payload)).data;
      }
      return (await api.post("/calendar", payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academicCalendar"] });
      setModalOpen(false);
      setLocalError(null);
      onNotice?.(editingEvent ? "Calendar event updated." : "Calendar event created.");
    },
    onError: (err) => setLocalError(getApiError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/calendar/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academicCalendar"] });
      setDeleteTarget(null);
      onNotice?.("Calendar event archived.");
    },
    onError: (err) => setLocalError(getApiError(err)),
  });

  const monthCells = useMemo(() => buildCalendarMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthLabel = useMemo(
    () => new Date(viewYear, viewMonth, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    [viewYear, viewMonth],
  );

  const selectedDayEvents = useMemo(
    () => events.filter((event) => eventOverlapsDate(event, selectedDate)),
    [events, selectedDate],
  );

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const monthEvents = useMemo(
    () =>
      events.filter((event) => {
        const start = normalizeDateKey(event.startDate);
        const end = normalizeDateKey(event.endDate);
        return start <= `${monthPrefix}-31` && end >= `${monthPrefix}-01`;
      }),
    [events, monthPrefix],
  );

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function jumpToToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayIso);
  }

  function openCreateModal(dateIso = selectedDate) {
    setEditingEvent(null);
    setLocalError(null);
    const defaultYearId = selectedYearFilter || academicYears.find((y) => y.isCurrent)?._id || academicYears[0]?._id || "";
    form.reset({
      academicYearId: defaultYearId,
      title: "",
      type: "event",
      startDate: dateIso,
      endDate: dateIso,
      allDay: true,
      description: "",
      appliesTo: "school",
      classId: "",
      sectionId: "",
    });
    setModalOpen(true);
  }

  function openEditModal(event: AcademicCalendarEventItem) {
    setEditingEvent(event);
    setLocalError(null);
    form.reset({
      academicYearId: event.academicYearId,
      title: event.title,
      type: event.type,
      startDate: normalizeDateKey(event.startDate),
      endDate: normalizeDateKey(event.endDate),
      allDay: event.allDay,
      description: event.description || "",
      appliesTo: event.appliesTo || "school",
      classId: event.classId || "",
      sectionId: event.sectionId || "",
    });
    setModalOpen(true);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] px-3 text-center text-sm font-semibold text-slate-900">{monthLabel}</span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={jumpToToday}>
            Today
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => calendarQuery.refetch()}
            disabled={calendarQuery.isFetching}
          >
            <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", calendarQuery.isFetching && "animate-spin")} />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by academic year"
            value={selectedYearFilter}
            onChange={(e) => setSelectedYearFilter(e.target.value)}
            className="input h-9 w-auto min-w-[155px] py-1 text-sm"
          >
            <option value="">All academic years</option>
            {academicYears.map((yr) => (
              <option key={yr._id} value={yr._id}>
                {yr.name}
                {yr.isCurrent ? " (Current)" : ""}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by event type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "" | CalendarEventType)}
            className="input h-9 w-auto min-w-[140px] py-1 text-sm"
          >
            <option value="">All types</option>
            {(Object.keys(CALENDAR_EVENT_META) as CalendarEventType[]).map((key) => (
              <option key={key} value={key}>
                {CALENDAR_EVENT_META[key].label}
              </option>
            ))}
          </select>

          {canWrite && (
            <Button type="button" size="sm" onClick={() => openCreateModal()}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add event
            </Button>
          )}
        </div>
      </div>

      {localError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {localError}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)]">
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {day}
                </div>
              ))}
            </div>

            {calendarQuery.isLoading ? (
              <div className="flex h-72 items-center justify-center text-sm text-slate-500" role="status">
                Loading calendar schedule…
              </div>
            ) : calendarQuery.isError ? (
              <div className="p-6 text-sm text-red-600" role="alert">
                {getApiError(calendarQuery.error)}
              </div>
            ) : (
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 border-slate-100">
                {monthCells.map((cell) => {
                  const dayEvents = events.filter((event) => eventOverlapsDate(event, cell.isoDate));
                  const isToday = cell.isoDate === todayIso;
                  const isSelected = cell.isoDate === selectedDate;
                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      onClick={() => setSelectedDate(cell.isoDate)}
                      className={cn(
                        "flex min-h-[96px] flex-col items-stretch p-1.5 text-left transition-colors hover:bg-slate-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500",
                        !cell.inCurrentMonth && "bg-slate-50/60 text-slate-400",
                        isSelected && "bg-primary-50/70 ring-2 ring-inset ring-primary-500/40",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                            isToday ? "bg-primary-600 text-white" : cell.inCurrentMonth ? "text-slate-700" : "text-slate-400",
                          )}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-medium text-slate-400">{dayEvents.length}</span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 2).map((event) => {
                          const meta = CALENDAR_EVENT_META[event.type] || CALENDAR_EVENT_META.event;
                          return (
                            <div
                              key={event._id}
                              className={cn(
                                "truncate rounded border px-1.5 py-0.5 text-[11px] font-medium",
                                meta.pillClass,
                              )}
                              title={event.title}
                            >
                              {event.title}
                            </div>
                          );
                        })}
                        {dayEvents.length > 2 && (
                          <p className="px-1 text-[10px] font-medium text-slate-500">+{dayEvents.length - 2} more</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{formatDate(selectedDate)}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedDayEvents.length === 0
                      ? "No events scheduled on this date"
                      : `${selectedDayEvents.length} scheduled item${selectedDayEvents.length === 1 ? "" : "s"}`}
                  </p>
                </div>
                {canWrite && (
                  <Button type="button" size="sm" variant="outline" onClick={() => openCreateModal(selectedDate)}>
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add here
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-sm text-slate-500">
                  Select another highlighted date or add a holiday, exam, or school event.
                </div>
              ) : (
                selectedDayEvents.map((event) => {
                  const meta = CALENDAR_EVENT_META[event.type] || CALENDAR_EVENT_META.event;
                  return (
                    <div key={event._id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                            <span className="text-xs text-slate-500 capitalize">{event.appliesTo} scope</span>
                          </div>
                          <p className="mt-1.5 font-semibold text-slate-900">{event.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatDate(event.startDate)}
                            {normalizeDateKey(event.endDate) !== normalizeDateKey(event.startDate)
                              ? ` — ${formatDate(event.endDate)}`
                              : ""}
                          </p>
                          {event.description && <p className="mt-2 text-xs leading-relaxed text-slate-600">{event.description}</p>}
                        </div>
                        {canWrite && (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${event.title}`}
                              onClick={() => openEditModal(event)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              aria-label={`Archive ${event.title}`}
                              onClick={() => setDeleteTarget(event)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-primary-600" />
                  <h3 className="text-base font-semibold text-slate-900">This month&apos;s agenda</h3>
                </div>
                <Badge variant="default">{monthEvents.length}</Badge>
              </div>
            </CardHeader>
            <CardContent className="max-h-[300px] space-y-2.5 overflow-y-auto">
              {monthEvents.length === 0 ? (
                <p className="text-sm text-slate-500">No entries recorded in {monthLabel}.</p>
              ) : (
                monthEvents.map((event) => {
                  const meta = CALENDAR_EVENT_META[event.type] || CALENDAR_EVENT_META.event;
                  return (
                    <button
                      key={event._id}
                      type="button"
                      onClick={() => setSelectedDate(normalizeDateKey(event.startDate))}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-left transition-colors hover:border-slate-200 hover:bg-white"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", meta.dotClass)} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">{event.title}</p>
                          <p className="text-xs text-slate-500">{formatDate(event.startDate)}</p>
                        </div>
                      </div>
                      <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEvent ? "Edit calendar event" : "New calendar event"}
        size="lg"
      >
        <form onSubmit={form.handleSubmit((data) => saveMutation.mutate(data))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Event title"
              placeholder="e.g., Winter Break or Mid-Term Exams"
              {...form.register("title")}
              error={form.formState.errors.title?.message}
            />
            <Select label="Event type" {...form.register("type")} error={form.formState.errors.type?.message}>
              {(Object.keys(CALENDAR_EVENT_META) as CalendarEventType[]).map((key) => (
                <option key={key} value={key}>
                  {CALENDAR_EVENT_META[key].label}
                </option>
              ))}
            </Select>
            <Select
              label="Academic year"
              {...form.register("academicYearId")}
              error={form.formState.errors.academicYearId?.message}
            >
              <option value="">Select academic year</option>
              {academicYears.map((yr) => (
                <option key={yr._id} value={yr._id}>
                  {yr.name}
                  {yr.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </Select>
            <Select label="Audience scope" {...form.register("appliesTo")} error={form.formState.errors.appliesTo?.message}>
              <option value="school">Entire school</option>
              <option value="class">Specific class</option>
              <option value="section">Specific section</option>
            </Select>
            <Input
              label="Start date"
              type="date"
              {...form.register("startDate")}
              error={form.formState.errors.startDate?.message}
            />
            <Input
              label="End date"
              type="date"
              {...form.register("endDate")}
              error={form.formState.errors.endDate?.message}
            />
          </div>

          {(watchedAppliesTo === "class" || watchedAppliesTo === "section") && (
            <div className="grid gap-4 sm:grid-cols-2">
              {canReadClasses && classesList.length > 0 ? (
                <Select label="Class" {...form.register("classId")} error={form.formState.errors.classId?.message}>
                  <option value="">Select class</option>
                  {classesList.map((cls) => (
                    <option key={cls._id} value={cls._id}>
                      {cls.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input label="Class ID" {...form.register("classId")} error={form.formState.errors.classId?.message} />
              )}

              {watchedAppliesTo === "section" &&
                (canReadClasses && availableSections.length > 0 ? (
                  <Select label="Section" {...form.register("sectionId")} error={form.formState.errors.sectionId?.message}>
                    <option value="">Select section</option>
                    {availableSections.map((sec) => (
                      <option key={sec._id} value={sec._id}>
                        {sec.name}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input label="Section ID" {...form.register("sectionId")} error={form.formState.errors.sectionId?.message} />
                ))}
            </div>
          )}

          <div>
            <label htmlFor="calendar-description" className="label">
              Notes / description
            </label>
            <textarea
              id="calendar-description"
              rows={3}
              {...form.register("description")}
              className="input min-h-[84px] py-2"
              placeholder="Optional instructions for students, teachers, or parents"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input type="checkbox" {...form.register("allDay")} className="h-4 w-4 rounded border-slate-300" />
            All-day calendar item
          </label>

          {localError && (
            <p className="text-sm text-red-600" role="alert">
              {localError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving…" : editingEvent ? "Save changes" : "Create event"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Archive calendar event"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Archive <span className="font-semibold text-slate-900">{deleteTarget?.title}</span>? It will be removed from active schedules while preserving audit history.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
            >
              {deleteMutation.isPending ? "Archiving…" : "Archive event"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
