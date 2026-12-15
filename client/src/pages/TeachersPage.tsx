import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BriefcaseBusiness,
  CalendarOff,
  Clock3,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  Users,
  UserX,
  Wallet,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Table } from "../components/ui/Table";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SpringNumber } from "../components/motion/SpringNumber";
import { summarizeTeachers, teachersToCsv } from "../components/admin/adminCoreHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, localCalendarDate } from "../utils";
import { TeacherStatus, CreateTeacherSchema, type CreateTeacher } from "@school-erp/shared";

type TeacherForm = CreateTeacher;
type TeacherRecord = Omit<TeacherForm, "subjects" | "classTeacherOf"> & {
  _id: string;
  subjects?: Array<string | { _id: string; name?: string; code?: string }>;
  classTeacherOf?: Array<string | { _id: string; displayName?: string; name?: string }>;
};
type TeacherResponse = {
  data: TeacherRecord[];
  statusCounts: Record<string, number>;
  pagination: { page: number; totalPages: number; total: number };
};

const newFormValues = (): TeacherForm => ({
  employeeId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  qualification: "",
  experience: 0,
  joiningDate: localCalendarDate(),
  salary: 0,
  subjects: [],
  classTeacherOf: [],
  status: TeacherStatus.ACTIVE,
});

const statusBadges: Record<string, "success" | "warning" | "danger" | "info"> = {
  active: "success",
  inactive: "danger",
  on_leave: "warning",
};

const statusLabel: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  on_leave: "On Leave",
};

export default function TeachersPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("teachers:write");
  const canDelete = hasPermission("teachers:delete");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<TeacherRecord | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<TeacherForm>({
    resolver: zodResolver(CreateTeacherSchema),
    defaultValues: newFormValues(),
  });

  const selectedSubjects = watch("subjects") ?? [];
  const selectedClassTeacherOf = watch("classTeacherOf") ?? [];

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery<TeacherResponse>({
    queryKey: ["teachers", page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: page.toString(), limit: "20" });
      if (search) params.append("search", search);
      if (statusFilter) params.append("status", statusFilter);
      const res = await api.get("/teachers?" + params);
      return res.data;
    },
  });

  const { data: subjects } = useQuery({
    queryKey: ["subjects", "all"],
    queryFn: async () => (await api.get("/academics/subjects")).data,
  });

  const { data: classes } = useQuery({
    queryKey: ["classes", "teacher-assignment-options"],
    queryFn: async () => {
      const options: { _id: string; displayName: string }[] = [];
      let p = 1;
      while (true) {
        const res = await api.get("/academics/classes", { params: { page: p, limit: 100 } });
        options.push(...res.data.data);
        if (p >= res.data.pagination.totalPages) return options;
        p++;
      }
    },
  });

  const teachers = useMemo(() => data?.data ?? [], [data?.data]);
  const facultyStats = useMemo(() => summarizeTeachers(teachers), [teachers]);

  const createMutation = useMutation({
    mutationFn: (formData: TeacherForm) => api.post("/teachers", formData),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teachers"] });
      setIsModalOpen(false);
      reset(newFormValues());
      addToast("Teacher added to faculty directory.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create teacher."), "error"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, formData }: { id: string; formData: Partial<TeacherForm> }) =>
      api.put("/teachers/" + id, formData),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teachers"] });
      setIsModalOpen(false);
      setEditingTeacher(null);
      reset(newFormValues());
      addToast("Teacher profile updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update teacher."), "error"),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => api.delete("/teachers/" + id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teachers"] });
      setDeactivateTarget(null);
      addToast("Teacher marked as inactive.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to deactivate teacher."), "error"),
  });

  const openCreate = () => {
    setEditingTeacher(null);
    reset(newFormValues());
    createMutation.reset();
    updateMutation.reset();
    setIsModalOpen(true);
  };

  const openEdit = (teacher: TeacherRecord) => {
    setEditingTeacher(teacher);
    reset({
      employeeId: teacher.employeeId,
      firstName: teacher.firstName,
      lastName: teacher.lastName || "",
      email: teacher.email,
      phone: teacher.phone || "",
      qualification: teacher.qualification || "",
      experience: teacher.experience || 0,
      joiningDate: teacher.joiningDate?.split("T")[0] || "",
      salary: teacher.salary || 0,
      subjects: (teacher.subjects ?? []).map((s: any) => (typeof s === "string" ? s : s._id)),
      classTeacherOf: (teacher.classTeacherOf ?? []).map((c: any) => (typeof c === "string" ? c : c._id)),
      status: teacher.status,
    });
    createMutation.reset();
    updateMutation.reset();
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingTeacher(null);
    reset(newFormValues());
  };

  const toggleMultiField = (field: "subjects" | "classTeacherOf", id: string) => {
    const current = field === "subjects" ? selectedSubjects : selectedClassTeacherOf;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    setValue(field, next, { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit = (formData: TeacherForm) => {
    if (editingTeacher) {
      const changes: Partial<TeacherForm> = { ...formData };
      if (!dirtyFields.subjects) delete changes.subjects;
      if (!dirtyFields.classTeacherOf) delete changes.classTeacherOf;
      updateMutation.mutate({ id: editingTeacher._id, formData: changes });
    } else {
      createMutation.mutate(formData);
    }
  };

  const exportCsv = () => {
    if (!teachers.length) return;
    const csv = teachersToCsv(teachers);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `teachers-directory-${localCalendarDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Faculty directory exported as CSV.", "success");
  };

  const columns = [
    {
      key: "firstName",
      header: "Teacher",
      render: (teacher: TeacherRecord) => (
        <div className="flex min-w-[190px] items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-xs font-bold text-primary-700">
            {(teacher.firstName?.[0] || "T") + (teacher.lastName?.[0] || "")}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">
              {teacher.firstName} {teacher.lastName}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500">{teacher.employeeId}</p>
          </div>
        </div>
      ),
    },
    {
      key: "email",
      header: "Contact",
      render: (teacher: TeacherRecord) => (
        <div>
          <p className="text-sm text-slate-700">{teacher.email}</p>
          <p className="text-xs text-slate-500">{teacher.phone || "No phone"}</p>
        </div>
      ),
    },
    {
      key: "assignments",
      header: "Academic Load",
      render: (teacher: TeacherRecord) => {
        const subs = teacher.subjects ?? [];
        const cls = teacher.classTeacherOf ?? [];
        return (
          <div className="flex max-w-[230px] flex-wrap gap-1">
            {cls.slice(0, 2).map((c: any, idx: number) => (
              <Badge key={`c-${idx}`} variant="info">
                CT: {typeof c === "object" ? c.displayName || c.name : "Class"}
              </Badge>
            ))}
            {subs.slice(0, 2).map((s: any, idx: number) => (
              <Badge key={`s-${idx}`} variant="secondary">
                {typeof s === "object" ? s.code || s.name : "Subject"}
              </Badge>
            ))}
            {subs.length + cls.length === 0 && <span className="text-xs text-slate-400">Unassigned</span>}
            {subs.length > 2 && <Badge variant="default">+{subs.length - 2}</Badge>}
          </div>
        );
      },
    },
    {
      key: "experience",
      header: "Profile",
      render: (teacher: TeacherRecord) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{teacher.qualification || "—"}</p>
          <p className="text-[11px] text-slate-500">{teacher.experience || 0} yrs exp</p>
        </div>
      ),
    },
    {
      key: "salary",
      header: "Salary",
      render: (teacher: TeacherRecord) => (
        <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(teacher.salary)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (teacher: TeacherRecord) => (
        <Badge variant={statusBadges[teacher.status] || "info"}>{statusLabel[teacher.status] || teacher.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (teacher: TeacherRecord) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(teacher)} title="Edit teacher">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && teacher.status !== "inactive" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeactivateTarget(teacher)}
              title="Deactivate teacher"
            >
              <UserMinus className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const mutationError = editingTeacher ? updateMutation.error : createMutation.error;
  const formSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">People · Faculty Studio</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Teachers</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Manage faculty profiles, subject and class-teacher allocations, payroll overview, and employment status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/teacher-absences"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <CalendarOff className="h-3.5 w-3.5 text-primary-600" />
            Absences &amp; Subs
          </Link>
          <Button size="sm" variant="outline" disabled={!teachers.length} onClick={exportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
          {canWrite && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add Teacher
            </Button>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Total Faculty", value: data?.pagination.total ?? 0, note: `${facultyStats.avgExperience} yrs avg exp`, icon: Users, tone: "bg-slate-100 text-slate-700" },
          { label: "Active", value: data?.statusCounts?.active ?? 0, note: `${facultyStats.classTeachersCount} class teachers in view`, icon: UserCheck, tone: "bg-emerald-50 text-emerald-700" },
          { label: "On Leave", value: data?.statusCounts?.on_leave ?? 0, note: "Temporarily away", icon: Clock3, tone: "bg-amber-50 text-amber-700" },
          { label: "Inactive", value: data?.statusCounts?.inactive ?? 0, note: "Archived / deactivated", icon: UserX, tone: "bg-rose-50 text-rose-700" },
          {
            label: "Payroll in View",
            value: facultyStats.totalPayroll,
            formatter: (v: number) => formatCurrency(Math.round(v)),
            note: `${facultyStats.count} listed`,
            icon: Wallet,
            tone: "bg-primary-50 text-primary-700",
          },
        ].map(({ label, value, formatter, note, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between p-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={value} formatter={formatter} />
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{note}</p>
              </div>
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Directory Table Card */}
      <Card>
        <CardHeader className="space-y-3 border-b border-slate-100 pb-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-950">Faculty Directory</h2>
              <p className="text-xs text-slate-500">
                Click any row to edit assignments or contact details.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="Search teachers"
                placeholder="Search name, ID, email..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-72"
                leftIcon={<Search className="h-4 w-4" />}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh teachers"
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: "", label: `All (${data?.pagination.total ?? 0})` },
                { value: "active", label: `Active (${data?.statusCounts?.active ?? 0})` },
                { value: "on_leave", label: `On Leave (${data?.statusCounts?.on_leave ?? 0})` },
                { value: "inactive", label: `Inactive (${data?.statusCounts?.inactive ?? 0})` },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value || "all"}
                type="button"
                onClick={() => {
                  setStatusFilter(chip.value);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition",
                  statusFilter === chip.value
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6" aria-label="Loading teachers">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : isError ? (
            <div className="px-6 py-12 text-center">
              <p className="font-semibold text-rose-700">Unable to load teachers</p>
              <p className="mt-1 text-sm text-slate-500">{(error as any)?.message || "Try again in a moment."}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : !teachers.length ? (
            <div className="px-6 py-14 text-center">
              <BriefcaseBusiness className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 font-semibold text-slate-900">
                {search || statusFilter ? "No teachers match these filters" : "No teachers found"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {search || statusFilter
                  ? "Adjust the search or status filter to broaden the directory."
                  : "Add the first teacher to start building the faculty directory."}
              </p>
              {!search && !statusFilter && canWrite && (
                <Button className="mt-4" size="sm" onClick={openCreate}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Teacher
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table
                  data={teachers}
                  columns={columns}
                  keyExtractor={(teacher) => teacher._id}
                  onRowClick={canWrite ? openEdit : undefined}
                />
              </div>
              {data && (
                <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500">
                    Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)} · {data.pagination.total}{" "}
                    teachers
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      disabled={page === 1 || isFetching}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((current) => Math.min(data.pagination.totalPages, current + 1))}
                      disabled={page >= data.pagination.totalPages || isFetching}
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

      {/* Modal: Create / Edit Teacher */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingTeacher ? `Edit Teacher — ${editingTeacher.firstName} ${editingTeacher.lastName || ""}` : "Add Teacher"}
        size="lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {mutationError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {getApiErrorMessage(mutationError, "Unable to save teacher. Please review the form and try again.")}
            </div>
          )}

          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Basic Information</p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <Input
                label="Employee ID"
                {...register("employeeId")}
                error={errors.employeeId?.message}
                readOnly={!!editingTeacher}
                placeholder="TCH-001"
              />
              <Input label="First Name" {...register("firstName")} error={errors.firstName?.message} />
              <Input label="Last Name" {...register("lastName")} error={errors.lastName?.message} />
              <Input label="Email" type="email" {...register("email")} error={errors.email?.message} />
              <Input label="Phone" type="tel" {...register("phone")} error={errors.phone?.message} />
              <Input label="Joining Date" type="date" {...register("joiningDate")} error={errors.joiningDate?.message} />
            </div>
          </section>

          <section>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Employment</p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <Input label="Qualification" {...register("qualification")} error={errors.qualification?.message} />
              <Input
                label="Experience (years)"
                type="number"
                {...register("experience", { valueAsNumber: true })}
                error={errors.experience?.message}
              />
              <Input
                label="Salary"
                type="number"
                {...register("salary", { valueAsNumber: true })}
                error={errors.salary?.message}
              />
              <Select label="Status" {...register("status")} error={errors.status?.message}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
          </section>

          {/* Tactile Pill Multi-Selectors */}
          <section className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Assigned Subjects ({selectedSubjects.length})
                </p>
                {selectedSubjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setValue("subjects", [], { shouldDirty: true })}
                    className="text-xs font-semibold text-primary-700 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-3">
                {(subjects?.data ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400">No subjects created yet.</p>
                ) : (
                  (subjects?.data ?? []).map((subject: any) => {
                    const active = selectedSubjects.includes(subject._id);
                    return (
                      <button
                        key={subject._id}
                        type="button"
                        onClick={() => toggleMultiField("subjects", subject._id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                          active
                            ? "border-primary-600 bg-primary-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        {subject.name} ({subject.code})
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Class Teacher Of ({selectedClassTeacherOf.length})
                </p>
                {selectedClassTeacherOf.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setValue("classTeacherOf", [], { shouldDirty: true })}
                    className="text-xs font-semibold text-primary-700 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-3">
                {(classes ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400">No classes created yet.</p>
                ) : (
                  (classes ?? []).map((item) => {
                    const active = selectedClassTeacherOf.includes(item._id);
                    return (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => toggleMultiField("classTeacherOf", item._id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                          active
                            ? "border-primary-600 bg-primary-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        {item.displayName}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" loading={formSaving}>
              {editingTeacher ? "Update Teacher" : "Create Teacher"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirm Deactivate Teacher */}
      <Modal
        isOpen={deactivateTarget !== null}
        onClose={() => setDeactivateTarget(null)}
        title="Deactivate Teacher"
        size="sm"
      >
        {deactivateTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Mark{" "}
              <strong>
                {deactivateTarget.firstName} {deactivateTarget.lastName}
              </strong>{" "}
              ({deactivateTarget.employeeId}) as <strong>inactive</strong>? Historical attendance and exam records are
              preserved.
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setDeactivateTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deactivateMutation.isPending}
                onClick={() => deactivateMutation.mutate(deactivateTarget._id)}
              >
                Deactivate
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
