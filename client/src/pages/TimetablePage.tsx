import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Save } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import api from "../lib/api";
import { useAuth } from "../hooks";
import {
  WeeklyTimetable,
  demoWeek,
} from "../components/workspace/WeeklyTimetable";
import { useUIStore } from "../store/uiStore";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
type TimetableForm = {
  academicYearId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  roomNumber: string;
  periodLabel: string;
};
const EMPTY_FORM: TimetableForm = {
  academicYearId: "",
  classId: "",
  sectionId: "",
  subjectId: "",
  teacherId: "",
  dayOfWeek: "1",
  startTime: "09:00",
  endTime: "09:45",
  roomNumber: "",
  periodLabel: "Period 1",
};

async function loadPages(
  path: string,
  filters = new URLSearchParams(),
  signal?: AbortSignal,
) {
  const rows = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams(filters);
    params.set("limit", "100");
    params.set("page", String(page));
    const { data } = await api.get(path, { params, signal });
    rows.push(...data.data);
    if (page >= data.pagination.totalPages) return { data: rows };
  }
}

export default function TimetablePage() {
  const [demo, setDemo] = useState(false);
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission("timetable:write");
  const [academicYearId, setAcademicYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TimetableForm>(EMPTY_FORM);
  const { data: years } = useQuery({
    queryKey: ["academicYears", "timetable"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });
  const { data: classes } = useQuery({
    queryKey: ["classes", "timetable"],
    enabled: canWrite,
    queryFn: ({ signal }) => loadPages("/academics/classes", undefined, signal),
  });
  const { data: filterSections } = useQuery({
    queryKey: ["sections", "timetable-filter", classId],
    enabled: canWrite && !!classId,
    queryFn: async () =>
      (await api.get(`/academics/sections?classId=${classId}`)).data,
  });
  const { data: formSections } = useQuery({
    queryKey: ["sections", "timetable-form", form.classId],
    enabled: canWrite && !!form.classId,
    queryFn: async () =>
      (await api.get(`/academics/sections?classId=${form.classId}`)).data,
  });
  const { data: subjects } = useQuery({
    queryKey: ["subjects", "timetable", form.classId],
    enabled: canWrite && !!form.classId,
    queryFn: async () =>
      (await api.get(`/academics/subjects?classId=${form.classId}`)).data,
  });
  const { data: teachers } = useQuery({
    queryKey: ["teachers", "timetable"],
    enabled: canWrite,
    queryFn: ({ signal }) =>
      loadPages("/teachers", new URLSearchParams({ status: "active" }), signal),
  });
  const {
    data: timetableData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [
      "timetable",
      academicYearId,
      classId,
      sectionId,
      teacherId,
      dayOfWeek,
    ],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: "100" });
      if (academicYearId) params.set("academicYearId", academicYearId);
      if (classId) params.set("classId", classId);
      if (sectionId) params.set("sectionId", sectionId);
      if (teacherId) params.set("teacherId", teacherId);
      if (dayOfWeek) params.set("dayOfWeek", dayOfWeek);
      return loadPages("/timetable", params, signal);
    },
  });
  const entries = timetableData?.data || [];
  const grouped = useMemo(
    () =>
      DAYS.map((name, index) => {
        const periods = entries.filter((item) => item.dayOfWeek === index + 1);
        const issues = new Map<string, Set<string>>();
        const id = (ref: any) => ref?._id ?? ref;
        for (let i = 0; i < periods.length; i++) {
          const first = periods[i];
          for (let j = i + 1; j < periods.length; j++) {
            const second = periods[j];
            // The timetable API sorts each day by start time.
            if (second.startTime >= first.endTime) break;
            if (id(first.academicYearId) !== id(second.academicYearId))
              continue;
            const labels = [];
            if (first.teacherId && id(first.teacherId) === id(second.teacherId))
              labels.push("Teacher");
            if (
              first.roomNumber &&
              first.roomNumber.toLowerCase() ===
                second.roomNumber?.toLowerCase()
            )
              labels.push("Room");
            if (
              first.classId &&
              id(first.classId) === id(second.classId) &&
              (!first.sectionId ||
                !second.sectionId ||
                id(first.sectionId) === id(second.sectionId))
            )
              labels.push("Class");
            for (const period of [first, second]) {
              if (labels.length)
                issues.set(
                  period._id,
                  new Set([...(issues.get(period._id) ?? []), ...labels]),
                );
            }
          }
        }
        return {
          name,
          day: index + 1,
          entries: periods.map((item) => ({
            ...item,
            conflicts: [...(issues.get(item._id) ?? [])],
          })),
        };
      }),
    [entries],
  );
  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };
  const createMutation = useMutation({
    mutationFn: (payload: TimetableForm) =>
      api.post("/timetable", {
        ...payload,
        sectionId: payload.sectionId || undefined,
        roomNumber: payload.roomNumber || undefined,
        periodLabel: payload.periodLabel || undefined,
        dayOfWeek: Number(payload.dayOfWeek),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      closeModal();
    },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TimetableForm }) =>
      api.patch(`/timetable/${id}`, {
        ...payload,
        sectionId: payload.sectionId || null,
        roomNumber: payload.roomNumber,
        periodLabel: payload.periodLabel,
        dayOfWeek: Number(payload.dayOfWeek),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      closeModal();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/timetable/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["timetable"] }),
  });
  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      academicYearId:
        academicYearId ||
        years?.data?.find((year: any) => year.isCurrent)?._id ||
        "",
      classId,
      sectionId,
      teacherId,
      dayOfWeek: dayOfWeek || "1",
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };
  const openEdit = (item: any) => {
    setEditingId(item._id);
    setForm({
      academicYearId: item.academicYearId?._id || item.academicYearId || "",
      classId: item.classId?._id || item.classId || "",
      sectionId: item.sectionId?._id || item.sectionId || "",
      subjectId: item.subjectId?._id || item.subjectId || "",
      teacherId: item.teacherId?._id || item.teacherId || "",
      dayOfWeek: String(item.dayOfWeek),
      startTime: item.startTime,
      endTime: item.endTime,
      roomNumber: item.roomNumber || "",
      periodLabel: item.periodLabel || "",
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };
  const formIssue =
    !form.academicYearId || !form.classId || !form.subjectId || !form.teacherId
      ? "Select an academic year, class, subject and teacher."
      : !form.startTime || !form.endTime || form.startTime >= form.endTime
        ? "Choose an end time after the start time."
        : "";
  const saveEntry = () => {
    if (formIssue) return;
    if (editingId) updateMutation.mutate({ id: editingId, payload: form });
    else createMutation.mutate(form);
  };
  const title =
    user?.role === "student"
      ? "My timetable"
      : user?.role === "teacher"
        ? "My teaching timetable"
        : "Timetable";
  const saving = createMutation.isPending || updateMutation.isPending;
  const addToast = useUIStore((state) => state.addToast);
  const moveMutation = useMutation({
    mutationFn: ({ id, day }: { id: string; day: number }) =>
      api.patch(`/timetable/${id}`, { dayOfWeek: day }),
    onSuccess: (_, { day }) => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      addToast(`Period moved to ${DAYS[day - 1]}.`, "success");
    },
    onError: (e: any) =>
      addToast(
        e.response?.data?.error || "Unable to move this period.",
        "error",
      ),
  });
  return (
    <div className="space-y-6 pb-8">
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {demo
              ? "Class 8 A � Demo timetable"
              : isLoading
                ? "Loading schedule�"
                : isError
                  ? "Schedule unavailable"
                  : `${entries.length} scheduled periods`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            aria-pressed={demo}
            onClick={() => setDemo(!demo)}
          >
            {demo ? "School timetable" : "View demo"}
          </Button>
          {canWrite && !demo && (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add period
            </Button>
          )}
        </div>
      </section>

      {canWrite && !demo && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold">Filters</h2>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Select
                label="Academic year"
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
              >
                <option value="">All years</option>
                {years?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                    {item.isCurrent ? " (Current)" : ""}
                  </option>
                ))}
              </Select>
              <Select
                label="Class"
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionId("");
                }}
              >
                <option value="">All classes</option>
                {classes?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.displayName}
                  </option>
                ))}
              </Select>
              <Select
                label="Section"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                disabled={!classId}
              >
                <option value="">All sections</option>
                {filterSections?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Teacher"
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
              >
                <option value="">All teachers</option>
                {teachers?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.firstName} {item.lastName}
                  </option>
                ))}
              </Select>
              <Select
                label="Day"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
              >
                <option value="">All days</option>
                {DAYS.map((day, i) => (
                  <option key={day} value={i + 1}>
                    {day}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>
      )}

      {!demo && isError ? (
        <div role="alert">
          Unable to load the timetable.{" "}
          <Button onClick={() => refetch()}>Retry</Button>
        </div>
      ) : (
        <WeeklyTimetable
          key={demo ? "demo" : "school"}
          loading={!demo && isLoading}
          grouped={
            demo
              ? demoWeek
              : grouped.filter(
                  (day) => !dayOfWeek || Number(dayOfWeek) === day.day,
                )
          }
          enabled={
            !demo &&
            canWrite &&
            !moveMutation.isPending &&
            !deleteMutation.isPending
          }
          onMove={(item, day) => moveMutation.mutate({ id: item._id, day })}
          onEdit={openEdit}
          onDelete={(item) => {
            if (window.confirm("Delete this timetable period?"))
              deleteMutation.mutate(item._id, {
                onError: () =>
                  addToast("Unable to delete this period.", "error"),
              });
          }}
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingId ? "Edit timetable period" : "Add timetable period"}
        size="lg"
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="Academic year"
              value={form.academicYearId}
              onChange={(e) =>
                setForm({ ...form, academicYearId: e.target.value })
              }
            >
              <option value="">Select academic year</option>
              {years?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Day"
              value={form.dayOfWeek}
              onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}
            >
              {DAYS.map((day, i) => (
                <option key={day} value={i + 1}>
                  {day}
                </option>
              ))}
            </Select>
            <Select
              label="Class"
              value={form.classId}
              onChange={(e) =>
                setForm({
                  ...form,
                  classId: e.target.value,
                  sectionId: "",
                  subjectId: "",
                })
              }
            >
              <option value="">Select class</option>
              {classes?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.displayName}
                </option>
              ))}
            </Select>
            <Select
              label="Section (optional)"
              value={form.sectionId}
              onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
              disabled={!form.classId}
            >
              <option value="">All sections</option>
              {formSections?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Subject"
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              disabled={!form.classId}
            >
              <option value="">Select subject</option>
              {subjects?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Teacher"
              value={form.teacherId}
              onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
            >
              <option value="">Select teacher</option>
              {teachers?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.firstName} {item.lastName}
                </option>
              ))}
            </Select>
            <Input
              label="Start time"
              type="time"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />
            <Input
              label="End time"
              type="time"
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            />
            <Input
              label="Period label (optional)"
              value={form.periodLabel}
              onChange={(e) =>
                setForm({ ...form, periodLabel: e.target.value })
              }
              placeholder="Period 1"
            />
            <Input
              label="Room (optional)"
              value={form.roomNumber}
              onChange={(e) => setForm({ ...form, roomNumber: e.target.value })}
              placeholder="Room 101"
            />
          </div>
          <div className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
            {formIssue ||
              "Class, teacher and room availability will be checked when saving."}
          </div>
          {(createMutation.isError || updateMutation.isError) && (
            <p
              className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
              role="alert"
            >
              {((createMutation.error || updateMutation.error) as any)?.response
                ?.data?.error ||
                "Unable to save this period. Please try again."}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button onClick={saveEntry} disabled={saving || !!formIssue}>
              <Save className="mr-2 h-4 w-4" />
              {saving
                ? "Saving..."
                : editingId
                  ? "Update period"
                  : "Save period"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
