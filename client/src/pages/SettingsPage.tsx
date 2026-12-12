import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRightLeft,
  Building2,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { formatDate, toDateInputValue, toIsoDateTime } from "../utils";
import { AcademicCalendarPanel } from "../components/settings/AcademicCalendarPanel";
import { AuditLogPanel } from "../components/settings/AuditLogPanel";
import { UserManagementPanel } from "../components/settings/UserManagementPanel";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { Select } from "../components/ui/Select";
import { Table } from "../components/ui/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/Tabs";

const schoolSchema = z.object({
  name: z.string().trim().min(2, "School name must be at least 2 characters").max(100),
  logo: z.union([z.literal(""), z.string().trim().url("Enter a valid image URL (https://...)")]),
  address: z.string().trim().min(5, "Please enter the school address").max(500),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(20),
  email: z.string().trim().email("Enter a valid email address"),
  session: z.string().trim().min(1, "Session is required").max(20),
  upiVpa: z.union([
    z.literal(""),
    z.string().trim().regex(/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/, "Enter a valid UPI ID (e.g., school@bank)"),
  ]),
  upiName: z.union([z.literal(""), z.string().trim().min(2, "Payee name must be at least 2 characters").max(100)]),
});

const yearSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(20),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    isCurrent: z.boolean().default(false),
  })
  .refine((val) => val.endDate >= val.startDate, {
    path: ["endDate"],
    message: "End date must be on or after start date",
  });

type SchoolFormValues = z.infer<typeof schoolSchema>;
type YearFormValues = z.infer<typeof yearSchema>;

interface AcademicYearRecord {
  _id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

interface TransitionPreview {
  fromAcademicYear: AcademicYearRecord;
  toAcademicYear: AcademicYearRecord;
  activeStudents: number;
  studentPolicy: string;
  canExecute: boolean;
}

function errorMessage(error: unknown): string {
  const value = error as { response?: { data?: { message?: string; error?: string } }; message?: string } | undefined;
  return value?.response?.data?.message || value?.response?.data?.error || value?.message || "Something went wrong. Please try again.";
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canWriteSettings = hasPermission("settings:write");
  const canReadCalendar = hasPermission("school:read");
  const canReadUsers = hasPermission("users:read");

  const initialTab = searchParams.get("tab") || "general";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [yearMode, setYearMode] = useState<"create" | "edit">("create");
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Transition wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [fromYearId, setFromYearId] = useState("");
  const [toYearId, setToYearId] = useState("");
  const [transitionReason, setTransitionReason] = useState("Annual session rollout");
  const [transitionConfirmed, setTransitionConfirmed] = useState(false);
  const [transitionPreview, setTransitionPreview] = useState<TransitionPreview | null>(null);

  const schoolQuery = useQuery({
    queryKey: ["school"],
    queryFn: async () => (await api.get("/settings/school")).data,
  });

  const yearsQuery = useQuery({
    queryKey: ["academicYears"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });

  const school = schoolQuery.data?.school || schoolQuery.data?.data || {};
  const years: AcademicYearRecord[] = yearsQuery.data?.data || [];

  const schoolForm = useForm<SchoolFormValues>({
    resolver: zodResolver(schoolSchema),
    defaultValues: { name: "", logo: "", address: "", phone: "", email: "", session: "", upiVpa: "", upiName: "" },
  });

  const yearForm = useForm<YearFormValues>({
    resolver: zodResolver(yearSchema),
    defaultValues: { name: "", startDate: "", endDate: "", isCurrent: false },
  });

  const watchedLogoUrl = schoolForm.watch("logo");

  useEffect(() => {
    if (school && school._id) {
      schoolForm.reset({
        name: school.name || "",
        logo: school.logo || "",
        address: school.address || "",
        phone: school.phone || "",
        email: school.email || "",
        session: school.session || "",
        upiVpa: school.settings?.payments?.upiVpa || "",
        upiName: school.settings?.payments?.upiName || school.name || "",
      });
    }
  }, [school, schoolForm]);

  const currentYear = useMemo(() => years.find((year) => year.isCurrent), [years]);

  function handleTabChange(nextTab: string) {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", nextTab);
      return next;
    });
  }

  const schoolMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.put("/settings/school", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["school"] });
      setNotice("School information and UPI payment settings saved successfully.");
    },
  });

  const createYearMutation = useMutation({
    mutationFn: (data: YearFormValues) =>
      api.post("/academic-years", {
        name: data.name.trim(),
        startDate: toIsoDateTime(data.startDate),
        endDate: toIsoDateTime(data.endDate),
        isCurrent: data.isCurrent,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academicYears"] });
      resetYearForm();
      setNotice("Academic year created successfully.");
    },
  });

  const updateYearMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: YearFormValues }) =>
      api.patch(`/academic-years/${id}`, {
        name: data.name.trim(),
        startDate: toIsoDateTime(data.startDate),
        endDate: toIsoDateTime(data.endDate),
        isCurrent: data.isCurrent,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academicYears"] });
      resetYearForm();
      setNotice("Academic year updated successfully.");
    },
  });

  const setCurrentYearMutation = useMutation({
    mutationFn: (id: string) => api.post(`/academic-years/${id}/set-current`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["academicYears"] });
      queryClient.invalidateQueries({ queryKey: ["school"] });
      setNotice("Current academic year switched cleanly.");
    },
  });

  const previewTransitionMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post("/academic-years/transition/preview", {
          fromAcademicYearId: fromYearId,
          toAcademicYearId: toYearId,
        })
      ).data,
    onSuccess: (res) => {
      setTransitionPreview(res.preview);
      setTransitionConfirmed(false);
    },
  });

  const executeTransitionMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post("/academic-years/transition/execute", {
          fromAcademicYearId: fromYearId,
          toAcademicYearId: toYearId,
          confirm: true,
          studentPolicy: "snapshot",
          reason: transitionReason.trim() || "Annual session rollout",
        })
      ).data,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["academicYears"] });
      queryClient.invalidateQueries({ queryKey: ["school"] });
      setWizardOpen(false);
      setTransitionPreview(null);
      setTransitionConfirmed(false);
      setNotice(
        `Session rolled over to target academic year (${res.activeStudents ?? 0} active student lifecycle snapshots recorded).`,
      );
    },
  });

  function resetYearForm() {
    setYearMode("create");
    setEditingYearId(null);
    yearForm.reset({ name: "", startDate: "", endDate: "", isCurrent: false });
  }

  function editYear(year: AcademicYearRecord) {
    setYearMode("edit");
    setEditingYearId(year._id);
    yearForm.reset({
      name: year.name || "",
      startDate: toDateInputValue(year.startDate),
      endDate: toDateInputValue(year.endDate),
      isCurrent: Boolean(year.isCurrent),
    });
    handleTabChange("academic-years");
  }

  function submitYear(data: YearFormValues) {
    if (yearMode === "edit" && editingYearId) {
      updateYearMutation.mutate({ id: editingYearId, data });
    } else {
      createYearMutation.mutate(data);
    }
  }

  function submitSchool(data: SchoolFormValues) {
    const { upiVpa, upiName, logo, ...profile } = data;
    const existingPayments = (school.settings?.payments as Record<string, unknown> | undefined) || {};
    const nextPayments = {
      ...existingPayments,
      ...(upiVpa.trim() ? { upiVpa: upiVpa.trim() } : {}),
      ...(upiName.trim() ? { upiName: upiName.trim() } : {}),
    };

    schoolMutation.mutate({
      ...profile,
      logo: logo.trim() ? logo.trim() : null,
      settings: {
        ...(school.settings || {}),
        payments: nextPayments,
      },
    });
  }

  function openTransitionWizard() {
    const source = currentYear?._id || years[0]?._id || "";
    const laterTarget =
      years.find((y) => y._id !== source && (!currentYear || y.startDate > currentYear.startDate))?._id || "";
    setFromYearId(source);
    setToYearId(laterTarget);
    setTransitionReason("Annual session rollout");
    setTransitionPreview(null);
    setTransitionConfirmed(false);
    previewTransitionMutation.reset();
    executeTransitionMutation.reset();
    setWizardOpen(true);
  }

  const busy =
    schoolMutation.isPending ||
    createYearMutation.isPending ||
    updateYearMutation.isPending ||
    setCurrentYearMutation.isPending;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-primary-950 px-5 py-6 text-white sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
              <Building2 className="h-3.5 w-3.5" />
              Control Center
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings &amp; school configuration</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Manage your school identity, UPI payments, academic sessions, calendar events, user access, and audit trail from one unified workspace.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Academic years</p>
              <p className="mt-1 text-xl font-semibold">{years.length}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Current session</p>
              <p className="mt-1 text-xl font-semibold">{currentYear?.name || school.session || "—"}</p>
            </div>
          </div>
        </div>
      </section>

      {notice && (
        <div
          className="flex items-center justify-between rounded-xl border border-primary-100 bg-primary-50 px-4 py-3 text-sm text-primary-800"
          role="status"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-4 text-xs font-medium text-primary-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="general">
            <Building2 className="mr-2 h-4 w-4" />
            School profile
          </TabsTrigger>
          <TabsTrigger value="academic-years">
            <CalendarDays className="mr-2 h-4 w-4" />
            Academic years
          </TabsTrigger>
          {canReadCalendar && (
            <TabsTrigger value="calendar">
              <CalendarRange className="mr-2 h-4 w-4" />
              Academic calendar
            </TabsTrigger>
          )}
          {canReadUsers && (
            <TabsTrigger value="users">
              <Users className="mr-2 h-4 w-4" />
              Users &amp; access
            </TabsTrigger>
          )}
          <TabsTrigger value="security">
            <ShieldCheck className="mr-2 h-4 w-4" />
            Audit &amp; security
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">School profile &amp; UPI payments</h2>
                <p className="mt-1 text-sm text-slate-500">
                  The UPI account below receives student fee payments directly. No payment gateway is involved.
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {schoolQuery.isLoading ? (
                <p role="status" className="text-sm text-slate-500">
                  Loading school information…
                </p>
              ) : schoolQuery.isError ? (
                <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700" role="alert">
                  {errorMessage(schoolQuery.error)}
                  <Button className="ml-3" size="sm" variant="outline" onClick={() => schoolQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : (
                <form onSubmit={schoolForm.handleSubmit(submitSchool)} className="space-y-6">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      {watchedLogoUrl ? (
                        <img
                          src={watchedLogoUrl}
                          alt="School logo preview"
                          className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white text-slate-400">
                          <Building2 className="h-7 w-7" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <Input
                          label="School logo URL"
                          placeholder="https://cdn.yourschool.edu/logo.png"
                          hint="Paste a hosted HTTPS image URL used on report cards, fee receipts, and headers."
                          {...schoolForm.register("logo")}
                          error={schoolForm.formState.errors.logo?.message}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <Input
                      label="School name"
                      {...schoolForm.register("name")}
                      error={schoolForm.formState.errors.name?.message}
                    />
                    <Input
                      label="Phone"
                      type="tel"
                      {...schoolForm.register("phone")}
                      error={schoolForm.formState.errors.phone?.message}
                    />
                    <Input
                      label="Email"
                      type="email"
                      {...schoolForm.register("email")}
                      error={schoolForm.formState.errors.email?.message}
                    />
                    <Input
                      label="Current session"
                      {...schoolForm.register("session")}
                      error={schoolForm.formState.errors.session?.message}
                    />
                    <Input
                      label="Address"
                      {...schoolForm.register("address")}
                      error={schoolForm.formState.errors.address?.message}
                      className="md:col-span-2"
                    />
                  </div>

                  <div className="rounded-2xl border border-primary-100 bg-primary-50/60 p-4 sm:p-5">
                    <div className="mb-4">
                      <h3 className="font-semibold text-slate-900">School UPI receiving account</h3>
                      <p className="mt-1 text-sm text-slate-600">
                        Use the school-owned UPI ID. Parents receive a dynamic QR with the exact fee amount and payment reference.
                      </p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Input
                        label="School UPI ID"
                        placeholder="school@bank"
                        {...schoolForm.register("upiVpa")}
                        error={schoolForm.formState.errors.upiVpa?.message}
                      />
                      <Input
                        label="UPI payee name"
                        placeholder="School name"
                        {...schoolForm.register("upiName")}
                        error={schoolForm.formState.errors.upiName?.message}
                      />
                    </div>
                  </div>

                  {canWriteSettings && (
                    <div className="flex justify-end border-t border-slate-100 pt-4">
                      <Button type="submit" disabled={schoolMutation.isPending}>
                        <Save className="mr-2 h-4 w-4" />
                        {schoolMutation.isPending ? "Saving…" : "Save changes"}
                      </Button>
                    </div>
                  )}

                  {schoolMutation.isError && (
                    <p className="text-sm text-red-600" role="alert">
                      {errorMessage(schoolMutation.error)}
                    </p>
                  )}
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="academic-years">
          <div className="space-y-5">
            {canWriteSettings && years.length >= 2 && (
              <div className="flex flex-col gap-4 rounded-2xl border border-primary-200 bg-gradient-to-r from-primary-50 via-white to-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Year-end session transition wizard</h3>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Safely roll the school over to a newer academic year inside a single database transaction with student lifecycle snapshots.
                    </p>
                  </div>
                </div>
                <Button type="button" onClick={openTransitionWizard} className="shrink-0">
                  <ArrowRightLeft className="mr-2 h-4 w-4" />
                  Transition session
                </Button>
              </div>
            )}

            <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
              <Card>
                <CardHeader>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {yearMode === "edit" ? "Edit academic year" : "Add academic year"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">Define session dates used across admissions, exams, and fees.</p>
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={yearForm.handleSubmit(submitYear)} className="space-y-4">
                    <Input
                      label="Year name"
                      placeholder="2026-27"
                      {...yearForm.register("name")}
                      error={yearForm.formState.errors.name?.message}
                    />
                    <Input
                      label="Start date"
                      type="date"
                      {...yearForm.register("startDate")}
                      error={yearForm.formState.errors.startDate?.message}
                    />
                    <Input
                      label="End date"
                      type="date"
                      {...yearForm.register("endDate")}
                      error={yearForm.formState.errors.endDate?.message}
                    />
                    <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
                      <input type="checkbox" {...yearForm.register("isCurrent")} className="h-4 w-4 rounded border-slate-300" />
                      Set as current academic year
                    </label>

                    <div className="flex gap-2 pt-2">
                      {canWriteSettings && (
                        <Button type="submit" disabled={busy}>
                          <Save className="mr-2 h-4 w-4" />
                          {yearMode === "edit" ? "Update year" : "Create year"}
                        </Button>
                      )}
                      {yearMode === "edit" && (
                        <Button type="button" variant="outline" onClick={resetYearForm}>
                          Cancel
                        </Button>
                      )}
                    </div>

                    {(createYearMutation.isError || updateYearMutation.isError || setCurrentYearMutation.isError) && (
                      <p className="text-sm text-red-600" role="alert">
                        {errorMessage(createYearMutation.error || updateYearMutation.error || setCurrentYearMutation.error)}
                      </p>
                    )}
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">Academic sessions</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {years.length} configured academic year{years.length === 1 ? "" : "s"}.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => yearsQuery.refetch()}
                        disabled={yearsQuery.isFetching}
                      >
                        <RefreshCw className={`mr-2 h-4 w-4 ${yearsQuery.isFetching ? "animate-spin" : ""}`} />
                        Refresh
                      </Button>
                      {canWriteSettings && (
                        <Button size="sm" onClick={resetYearForm}>
                          <Plus className="mr-2 h-4 w-4" />
                          Add
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {yearsQuery.isLoading ? (
                    <p role="status" className="p-6 text-sm text-slate-500">
                      Loading academic years…
                    </p>
                  ) : yearsQuery.isError ? (
                    <div className="p-6 text-sm text-red-600" role="alert">
                      {errorMessage(yearsQuery.error)}
                    </div>
                  ) : (
                    <Table
                      data={years}
                      keyExtractor={(year) => year._id}
                      emptyMessage="No academic years configured yet."
                      columns={[
                        {
                          key: "name",
                          header: "Academic year",
                          render: (year) => <span className="font-medium text-slate-900">{year.name}</span>,
                        },
                        {
                          key: "startDate",
                          header: "Starts",
                          render: (year) => formatDate(year.startDate),
                        },
                        {
                          key: "endDate",
                          header: "Ends",
                          render: (year) => formatDate(year.endDate),
                        },
                        {
                          key: "isCurrent",
                          header: "Status",
                          render: (year) => (
                            <Badge variant={year.isCurrent ? "success" : "default"}>
                              {year.isCurrent ? "Current" : "Inactive"}
                            </Badge>
                          ),
                        },
                        {
                          key: "actions",
                          header: "Actions",
                          render: (year) =>
                            canWriteSettings ? (
                              <div className="flex flex-wrap items-center gap-1">
                                <Button variant="ghost" size="sm" onClick={() => editYear(year)}>
                                  Edit
                                </Button>
                                {!year.isCurrent && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-primary-700 hover:bg-primary-50"
                                    disabled={setCurrentYearMutation.isPending}
                                    onClick={() => setCurrentYearMutation.mutate(year._id)}
                                  >
                                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                    Set current
                                  </Button>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Read only</span>
                            ),
                        },
                      ]}
                    />
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {canReadCalendar && (
          <TabsContent value="calendar">
            <AcademicCalendarPanel defaultAcademicYearId={currentYear?._id} onNotice={setNotice} />
          </TabsContent>
        )}

        {canReadUsers && (
          <TabsContent value="users">
            <UserManagementPanel onNotice={setNotice} />
          </TabsContent>
        )}

        <TabsContent value="security">
          <AuditLogPanel onNotice={setNotice} />
        </TabsContent>
      </Tabs>

      <Modal
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Academic year transition wizard"
        size="lg"
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="From academic year"
              value={fromYearId}
              onChange={(e) => {
                setFromYearId(e.target.value);
                setTransitionPreview(null);
              }}
            >
              <option value="">Select source year</option>
              {years.map((yr) => (
                <option key={yr._id} value={yr._id}>
                  {yr.name}
                  {yr.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </Select>

            <Select
              label="To academic year (must start later)"
              value={toYearId}
              onChange={(e) => {
                setToYearId(e.target.value);
                setTransitionPreview(null);
              }}
            >
              <option value="">Select target year</option>
              {years.map((yr) => (
                <option key={yr._id} value={yr._id}>
                  {yr.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-sm text-slate-600">
              Preview active enrollment impact before switching the active school session.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!fromYearId || !toYearId || previewTransitionMutation.isPending}
              onClick={() => previewTransitionMutation.mutate()}
            >
              {previewTransitionMutation.isPending ? "Calculating…" : "Preview impact"}
            </Button>
          </div>

          {previewTransitionMutation.isError && (
            <p className="text-sm text-red-600" role="alert">
              {errorMessage(previewTransitionMutation.error)}
            </p>
          )}

          {transitionPreview && (
            <div className="space-y-4 rounded-2xl border border-primary-200 bg-primary-50/50 p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-xs text-slate-500">Transition route</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {transitionPreview.fromAcademicYear.name} → {transitionPreview.toAcademicYear.name}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-xs text-slate-500">Active students</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{transitionPreview.activeStudents}</p>
                </div>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <p className="text-xs text-slate-500">Student policy</p>
                  <p className="mt-1 text-sm font-semibold capitalize text-slate-900">
                    {transitionPreview.studentPolicy}
                  </p>
                </div>
              </div>

              <Input
                label="Audit reason"
                value={transitionReason}
                onChange={(e) => setTransitionReason(e.target.value)}
                placeholder="Annual session rollout"
              />

              <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <input
                  type="checkbox"
                  checked={transitionConfirmed}
                  onChange={(e) => setTransitionConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400"
                />
                <span>
                  Confirm switching the active session to <strong>{transitionPreview.toAcademicYear.name}</strong> and recording lifecycle snapshots for{" "}
                  <strong>{transitionPreview.activeStudents}</strong> active students.
                </span>
              </label>
            </div>
          )}

          {executeTransitionMutation.isError && (
            <p className="text-sm text-red-600" role="alert">
              {errorMessage(executeTransitionMutation.error)}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setWizardOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!transitionPreview || !transitionConfirmed || executeTransitionMutation.isPending}
              onClick={() => executeTransitionMutation.mutate()}
            >
              {executeTransitionMutation.isPending ? "Executing rollover…" : "Execute transition"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
