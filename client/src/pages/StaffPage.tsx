import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  BarChart3,
  BriefcaseBusiness,
  Building2,
  Clock3,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Table } from "../components/ui/Table";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { Pagination } from "../components/ui/Pagination";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  staffToCsv,
  summarizeStaff,
  type StaffRecordLike,
} from "../components/operations/operationsHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, localCalendarDate } from "../utils";

type StaffFormState = {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  employmentType: "full_time" | "part_time" | "contract";
  joiningDate: string;
  salary: string;
  status: "active" | "on_leave" | "inactive";
};

const emptyForm = (): StaffFormState => ({
  employeeId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  department: "",
  designation: "",
  employmentType: "full_time",
  joiningDate: localCalendarDate(),
  salary: "0",
  status: "active",
});

const STATUS_BADGE: Record<string, "success" | "warning" | "danger" | "default"> = {
  active: "success",
  on_leave: "warning",
  inactive: "danger",
};

const EMPLOYMENT_LABELS: Record<string, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
};

export default function StaffPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("staff:write");
  const canDelete = hasPermission("staff:delete");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRecordLike | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<StaffRecordLike | null>(null);
  const [form, setForm] = useState<StaffFormState>(emptyForm());

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["staff", page, search.trim(), statusFilter],
    queryFn: async ({ signal }) =>
      (
        await api.get("/staff", {
          signal,
          params: {
            page,
            limit: 25,
            search: search.trim() || undefined,
            status: statusFilter || undefined,
          },
        })
      ).data,
  });

  const staffList = useMemo(() => (data?.data ?? []) as StaffRecordLike[], [data?.data]);
  const staffSummary = useMemo(() => summarizeStaff(staffList), [staffList]);

  const total = Number(data?.pagination?.total ?? 0);
  const activeCount = Number(data?.summary?.active ?? 0);
  const departmentCount = Number(data?.summary?.departments ?? 0);

  const createMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => (await api.post("/staff", payload)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      closeModal();
      addToast("Staff member added to directory.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create staff member."), "error"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      (await api.put(`/staff/${id}`, payload)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      closeModal();
      addToast("Staff profile updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update staff profile."), "error"),
  });

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/staff/${id}`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      setDeactivateTarget(null);
      addToast("Staff member marked as inactive.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to deactivate staff member."), "error"),
  });

  function closeModal() {
    setIsModalOpen(false);
    setEditingStaff(null);
    setForm(emptyForm());
  }

  const openCreate = () => {
    setEditingStaff(null);
    setForm(emptyForm());
    setIsModalOpen(true);
  };

  const openEdit = (person: StaffRecordLike) => {
    setEditingStaff(person);
    setForm({
      employeeId: person.employeeId || "",
      firstName: person.firstName || "",
      lastName: person.lastName || "",
      email: person.email || "",
      phone: person.phone || "",
      department: person.department || "",
      designation: person.designation || "",
      employmentType: (person.employmentType as StaffFormState["employmentType"]) || "full_time",
      joiningDate: person.joiningDate ? String(person.joiningDate).slice(0, 10) : localCalendarDate(),
      salary: String(person.salary ?? 0),
      status: (person.status as StaffFormState["status"]) || "active",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const payload: Record<string, unknown> = {
      ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      department: form.department.trim(),
      designation: form.designation.trim(),
      employmentType: form.employmentType,
      joiningDate: form.joiningDate,
      salary: Math.max(0, Number(form.salary || 0)),
      status: form.status,
    };
    if (editingStaff) {
      updateMutation.mutate({ id: editingStaff._id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const exportCsv = () => {
    if (!staffList.length) return;
    const csv = staffToCsv(staffList, staffSummary.hasSalaryData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `staff-directory-${localCalendarDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Staff directory exported as CSV.", "success");
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const columns = [
    {
      key: "firstName",
      header: "Staff Member",
      render: (person: StaffRecordLike) => (
        <div className="flex min-w-[180px] items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500/20 to-cyan-500/20 text-xs font-bold text-primary-700">
            {(person.firstName?.[0] || "S") + (person.lastName?.[0] || "")}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">
              {`${person.firstName || ""} ${person.lastName || ""}`.trim() || "—"}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500">{person.employeeId || "—"}</p>
          </div>
        </div>
      ),
    },
    {
      key: "department",
      header: "Department & Role",
      render: (person: StaffRecordLike) => (
        <div>
          <p className="text-sm font-medium text-slate-800">{person.designation || "—"}</p>
          <p className="text-xs text-slate-500">{person.department || "General"}</p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (person: StaffRecordLike) => (
        <div>
          <p className="text-xs text-slate-700">{person.email}</p>
          <p className="font-mono text-[11px] text-slate-500">{person.phone || "—"}</p>
        </div>
      ),
    },
    {
      key: "employmentType",
      header: "Type",
      render: (person: StaffRecordLike) => (
        <Badge variant="secondary">{EMPLOYMENT_LABELS[person.employmentType] || person.employmentType}</Badge>
      ),
    },
    ...(staffSummary.hasSalaryData
      ? [
          {
            key: "salary",
            header: "Salary",
            render: (person: StaffRecordLike) => (
              <span className="font-mono text-xs font-bold text-slate-900">
                {typeof person.salary === "number" ? formatCurrency(person.salary) : "—"}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "status",
      header: "Status",
      render: (person: StaffRecordLike) => (
        <Badge variant={STATUS_BADGE[person.status] || "default"} className="capitalize">
          {(person.status || "unknown").replace(/_/g, " ")}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (person: StaffRecordLike) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(person)} title="Edit staff member">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && person.status !== "inactive" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeactivateTarget(person)}
              title="Deactivate staff member"
            >
              <UserMinus className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Operations Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8"
      >
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
        </div>
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
              <span className="telemetry-dot" />
              Operations · Workforce Deck
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />
              <span>
                Staff &amp;{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  HR Studio
                </span>
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Manage administrative, support, transport, and operations staff across departments with live headcount
              telemetry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!staffList.length}
              onClick={exportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-cyan-300" />
              Export CSV
            </button>
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add Staff
              </Button>
            )}
          </div>
        </div>
      </motion.section>

      {/* Spotlight KPI Deck */}
      <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Directory</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={total} />
                </p>
                <p className="mt-1 text-xs text-slate-500">Total matching staff</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <Users className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Active Staff</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={activeCount} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{staffSummary.onLeave} on leave in view</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <UserCheck className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Departments</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={departmentCount} />
                </p>
                <p className="mt-1 text-xs text-slate-500">Operational units</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <Building2 className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  {staffSummary.hasSalaryData ? "Payroll in View" : "Full-Time Ratio"}
                </p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  {staffSummary.hasSalaryData ? (
                    <SpringNumber
                      value={staffSummary.totalPayroll}
                      formatter={(v) => formatCurrency(Math.round(v))}
                    />
                  ) : (
                    <SpringNumber value={staffSummary.byType.full_time} />
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {staffSummary.byType.full_time} FT · {staffSummary.byType.part_time} PT ·{" "}
                  {staffSummary.byType.contract} Contract
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600">
                {staffSummary.hasSalaryData ? <Wallet className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Department Analytics Chart */}
      {staffSummary.departmentChart.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Department Headcount</h2>
                <p className="text-xs text-slate-500">Distribution across currently visible staff records</p>
              </div>
            </div>
            <Badge variant="info">{staffSummary.departmentChart.length} units</Badge>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={staffSummary.departmentChart} margin={{ top: 6, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="staffDeptBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0.8} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => [`${val} staff`, "Headcount"]} />
                  <Bar dataKey="count" fill="url(#staffDeptBarGrad)" radius={[8, 8, 2, 2]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Directory Table Card */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">Staff Directory</h2>
              <p className="text-xs text-slate-500">
                Search by name, employee ID, department, or designation. Click any row to edit.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="Search staff"
                placeholder="Search staff..."
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                leftIcon={<Search className="h-4 w-4" />}
                className="sm:w-72"
              />
              <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", isFetching && "animate-spin")} />
                Refresh
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: "", label: "All Status" },
                { value: "active", label: "Active" },
                { value: "on_leave", label: "On Leave" },
                { value: "inactive", label: "Inactive" },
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
                    : "border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {isError ? (
            <div className="rounded-xl border border-rose-300/50 bg-rose-500/10 p-4 text-sm text-rose-700" role="alert">
              Unable to load staff directory.{" "}
              <Button className="ml-2" size="sm" variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <Table
              data={staffList}
              columns={columns}
              keyExtractor={(person) => person._id}
              onRowClick={canWrite ? openEdit : undefined}
              isLoading={isLoading}
              emptyMessage={search || statusFilter ? "No staff match your current filters." : "No staff records found."}
            />
          )}
          {data?.pagination && data.pagination.totalPages > 1 && (
            <div className="mt-4">
              <Pagination
                page={page}
                totalPages={data.pagination.totalPages}
                total={data.pagination.total}
                onPageChange={setPage}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Create / Edit Staff */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingStaff ? `Edit Staff — ${editingStaff.firstName} ${editingStaff.lastName || ""}` : "Add Staff Member"}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Employee ID (optional)"
              value={form.employeeId}
              onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
              readOnly={Boolean(editingStaff)}
              placeholder="Auto-generated if blank"
            />
            <Input
              label="Joining Date"
              type="date"
              required
              value={form.joiningDate}
              onChange={(e) => setForm((f) => ({ ...f, joiningDate: e.target.value }))}
            />
            <Input
              label="First Name"
              required
              value={form.firstName}
              onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
            />
            <Input
              label="Last Name"
              required
              value={form.lastName}
              onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
            />
            <Input
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
            <Input
              label="Phone (min 7 digits)"
              type="tel"
              required
              minLength={7}
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
            <Input
              label="Department"
              required
              placeholder="Administration, Transport, Library..."
              value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
            />
            <Input
              label="Designation"
              required
              placeholder="Office Coordinator, Librarian, Driver..."
              value={form.designation}
              onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
            />
            <Select
              label="Employment Type"
              value={form.employmentType}
              onChange={(e) =>
                setForm((f) => ({ ...f, employmentType: e.target.value as StaffFormState["employmentType"] }))
              }
            >
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
            </Select>
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as StaffFormState["status"] }))}
            >
              <option value="active">Active</option>
              <option value="on_leave">On Leave</option>
              <option value="inactive">Inactive</option>
            </Select>
            <Input
              label="Monthly Salary"
              type="number"
              min="0"
              value={form.salary}
              onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))}
              className="md:col-span-2"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200/70 pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" loading={isSaving}>
              <BriefcaseBusiness className="mr-1.5 h-4 w-4" />
              {editingStaff ? "Update Staff" : "Create Staff"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirm Deactivate */}
      <Modal
        isOpen={deactivateTarget !== null}
        onClose={() => setDeactivateTarget(null)}
        title="Deactivate Staff Member"
        size="sm"
      >
        {deactivateTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Mark{" "}
              <strong>
                {deactivateTarget.firstName} {deactivateTarget.lastName}
              </strong>{" "}
              ({deactivateTarget.employeeId}) as <strong>inactive</strong>? Historical audit records are preserved.
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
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
