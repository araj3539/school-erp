import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  Edit3,
  Gauge,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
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
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import { summarizeAcademics } from "../components/admin/adminCoreHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn } from "../utils";

const classSchema = z.object({
  name: z.string().min(1, "Class name is required"),
  displayName: z.string().min(1, "Display name is required"),
  roomNumber: z.string().optional(),
  capacity: z.coerce.number().min(1).default(40),
  classTeacherId: z.string().optional(),
});

const sectionSchema = z.object({
  name: z.string().min(1, "Section name is required"),
  classId: z.string().min(1, "Select a parent class"),
  capacity: z.coerce.number().min(1).default(40),
});

const subjectSchema = z.object({
  name: z.string().min(1, "Subject name is required"),
  code: z.string().min(1, "Subject code is required"),
  classIds: z.array(z.string()).min(1, "Select at least one class"),
  teacherId: z.string().optional(),
});

type ClassForm = z.infer<typeof classSchema>;
type SectionForm = z.infer<typeof sectionSchema>;
type SubjectForm = z.infer<typeof subjectSchema>;

const tabs = [
  { value: "classes", label: "Classes", singular: "Class" },
  { value: "sections", label: "Sections", singular: "Section" },
  { value: "subjects", label: "Subjects", singular: "Subject" },
  { value: "overview", label: "Capacity Map", singular: "Class" },
] as const;

type TabValue = (typeof tabs)[number]["value"];

export default function ClassesPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("classes:write");
  const canDelete = hasPermission("classes:delete");

  const [activeTab, setActiveTab] = useState<TabValue>("classes");
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: "classes" | "sections" | "subjects"; item: any } | null>(
    null,
  );
  const [governanceTarget, setGovernanceTarget] = useState<any | null>(null);

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });
  const sectionsQuery = useQuery({
    queryKey: ["sections"],
    queryFn: async () => (await api.get("/academics/sections")).data,
  });
  const subjectsQuery = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await api.get("/academics/subjects")).data,
  });
  const teachersQuery = useQuery({
    queryKey: ["teachers", "all"],
    queryFn: async () => (await api.get("/teachers?limit=100")).data,
  });

  const governanceQuery = useQuery({
    queryKey: ["section-governance", governanceTarget?._id],
    enabled: Boolean(governanceTarget?._id),
    queryFn: async () => {
      const classId =
        typeof governanceTarget.classId === "object" ? governanceTarget.classId._id : governanceTarget.classId;
      return (
        await api.post("/students/governance/section", {
          classId,
          sectionId: governanceTarget._id,
        })
      ).data;
    },
  });

  const classForm = useForm<ClassForm>({ resolver: zodResolver(classSchema), defaultValues: { capacity: 40 } });
  const sectionForm = useForm<SectionForm>({ resolver: zodResolver(sectionSchema), defaultValues: { capacity: 40 } });
  const subjectForm = useForm<SubjectForm>({
    resolver: zodResolver(subjectSchema),
    defaultValues: { classIds: [] },
  });

  const selectedSubjectClassIds = subjectForm.watch("classIds") ?? [];

  const invalidateAcademics = () => {
    void queryClient.invalidateQueries({ queryKey: ["classes"] });
    void queryClient.invalidateQueries({ queryKey: ["sections"] });
    void queryClient.invalidateQueries({ queryKey: ["subjects"] });
  };

  const classCreateMutation = useMutation({
    mutationFn: (data: ClassForm) => api.post("/academics/classes", data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Class created.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create class."), "error"),
  });

  const classUpdateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ClassForm> }) => api.put(`/academics/classes/${id}`, data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Class updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update class."), "error"),
  });

  const sectionCreateMutation = useMutation({
    mutationFn: (data: SectionForm) => api.post("/academics/sections", data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Section created.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create section."), "error"),
  });

  const sectionUpdateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SectionForm> }) =>
      api.put(`/academics/sections/${id}`, data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Section updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update section."), "error"),
  });

  const subjectCreateMutation = useMutation({
    mutationFn: (data: SubjectForm) => api.post("/academics/subjects", data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Subject created.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create subject."), "error"),
  });

  const subjectUpdateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SubjectForm> }) =>
      api.put(`/academics/subjects/${id}`, data),
    onSuccess: () => {
      invalidateAcademics();
      closeModal();
      addToast("Subject updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update subject."), "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ type, id }: { type: "classes" | "sections" | "subjects"; id: string }) =>
      api.delete(`/academics/${type}/${id}`),
    onSuccess: (_res, vars) => {
      invalidateAcademics();
      setDeleteTarget(null);
      addToast(`${vars.type.slice(0, -1)} deleted.`, "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Cannot delete this item while it is referenced."), "error"),
  });

  function closeModal() {
    setIsModalOpen(false);
    setEditingItem(null);
    classForm.reset({ name: "", displayName: "", roomNumber: "", capacity: 40, classTeacherId: "" });
    sectionForm.reset({ name: "", classId: "", capacity: 40 });
    subjectForm.reset({ name: "", code: "", classIds: [], teacherId: "" });
  }

  const classesList = useMemo(() => classesQuery.data?.data ?? [], [classesQuery.data?.data]);
  const sectionsList = useMemo(() => sectionsQuery.data?.data ?? [], [sectionsQuery.data?.data]);
  const subjectsList = useMemo(() => subjectsQuery.data?.data ?? [], [subjectsQuery.data?.data]);
  const activeTeachers = useMemo(
    () => (teachersQuery.data?.data ?? []).filter((t: any) => t.status === "active"),
    [teachersQuery.data?.data],
  );

  const academicSummary = useMemo(
    () => summarizeAcademics(classesList, sectionsList, subjectsList),
    [classesList, sectionsList, subjectsList],
  );

  const entityTab: "classes" | "sections" | "subjects" = activeTab === "overview" ? "classes" : activeTab;

  const openCreate = () => {
    setEditingItem(null);
    if (entityTab === "classes") {
      classForm.reset({ name: "", displayName: "", roomNumber: "", capacity: 40, classTeacherId: "" });
    } else if (entityTab === "sections") {
      sectionForm.reset({ name: "", classId: classesList[0]?._id || "", capacity: 40 });
    } else {
      subjectForm.reset({ name: "", code: "", classIds: [], teacherId: "" });
    }
    setIsModalOpen(true);
  };

  const openEdit = (item: any) => {
    setEditingItem(item);
    if (entityTab === "classes") {
      classForm.reset({
        name: item.name,
        displayName: item.displayName,
        roomNumber: item.roomNumber || "",
        capacity: item.capacity || 40,
        classTeacherId: item.classTeacherId?._id || "",
      });
    } else if (entityTab === "sections") {
      sectionForm.reset({
        name: item.name,
        classId: item.classId?._id || item.classId || "",
        capacity: item.capacity || 40,
      });
    } else {
      subjectForm.reset({
        name: item.name,
        code: item.code,
        classIds: item.classIds?.map((c: any) => (typeof c === "string" ? c : c._id)) || [],
        teacherId: item.teacherId?._id || "",
      });
    }
    setIsModalOpen(true);
  };

  const records = useMemo(() => {
    const source = entityTab === "classes" ? classesList : entityTab === "sections" ? sectionsList : subjectsList;
    const query = search.trim().toLowerCase();
    if (!query) return source;
    return source.filter((item: any) => JSON.stringify(item).toLowerCase().includes(query));
  }, [entityTab, classesList, sectionsList, subjectsList, search]);

  const query = entityTab === "classes" ? classesQuery : entityTab === "sections" ? sectionsQuery : subjectsQuery;
  const isLoading = query.isLoading;
  const mutationError =
    classCreateMutation.error ||
    classUpdateMutation.error ||
    sectionCreateMutation.error ||
    sectionUpdateMutation.error ||
    subjectCreateMutation.error ||
    subjectUpdateMutation.error;
  const isSaving =
    classCreateMutation.isPending ||
    classUpdateMutation.isPending ||
    sectionCreateMutation.isPending ||
    sectionUpdateMutation.isPending ||
    subjectCreateMutation.isPending ||
    subjectUpdateMutation.isPending;

  const currentTab = tabs.find((tab) => tab.value === activeTab)!;

  const toggleSubjectClass = (id: string) => {
    const next = selectedSubjectClassIds.includes(id)
      ? selectedSubjectClassIds.filter((c) => c !== id)
      : [...selectedSubjectClassIds, id];
    subjectForm.setValue("classIds", next, { shouldValidate: true });
  };

  const classColumns = [
    {
      key: "name",
      header: "Class",
      render: (item: any) => (
        <div>
          <p className="font-semibold text-slate-900">{item.displayName}</p>
          <p className="text-xs text-slate-500">Code: {item.name}</p>
        </div>
      ),
    },
    {
      key: "classTeacherId",
      header: "Class Teacher",
      render: (item: any) =>
        item.classTeacherId ? (
          <span className="font-medium text-slate-800">
            {item.classTeacherId.firstName} {item.classTeacherId.lastName}
          </span>
        ) : (
          <Badge variant="warning">Unassigned</Badge>
        ),
    },
    { key: "roomNumber", header: "Room", render: (item: any) => item.roomNumber || "—" },
    {
      key: "capacity",
      header: "Capacity",
      render: (item: any) => <Badge variant="info">{item.capacity || 0} seats</Badge>,
    },
    {
      key: "sectionIds",
      header: "Sections",
      render: (item: any) => <span className="font-semibold tabular-nums">{item.sectionIds?.length || 0}</span>,
    },
    {
      key: "actions",
      header: "",
      render: (item: any) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(item)} title="Edit class">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteTarget({ type: "classes", item })}
              title="Delete class"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const sectionColumns = [
    { key: "name", header: "Section", render: (item: any) => <span className="font-semibold text-slate-900">{item.name}</span> },
    {
      key: "classId",
      header: "Class",
      render: (item: any) => item.classId?.displayName || "Unassigned",
    },
    {
      key: "capacity",
      header: "Seat Limit",
      render: (item: any) => <Badge variant="info">{item.capacity || 0} seats</Badge>,
    },
    {
      key: "actions",
      header: "",
      render: (item: any) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setGovernanceTarget(item)}
            title="Inspect live enrollment capacity"
          >
            <Gauge className="mr-1 h-3.5 w-3.5 text-primary-600" />
            Capacity
          </Button>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(item)} title="Edit section">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteTarget({ type: "sections", item })}
              title="Delete section"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const subjectColumns = [
    {
      key: "name",
      header: "Subject",
      render: (item: any) => (
        <div>
          <p className="font-semibold text-slate-900">{item.name}</p>
          <p className="font-mono text-xs text-slate-500">{item.code}</p>
        </div>
      ),
    },
    {
      key: "classIds",
      header: "Assigned Classes",
      render: (item: any) => (
        <div className="flex max-w-md flex-wrap gap-1">
          {(item.classIds ?? []).slice(0, 4).map((c: any) => (
            <Badge key={c._id || c} variant="secondary">
              {c.displayName || c.name || "Class"}
            </Badge>
          ))}
          {(item.classIds?.length ?? 0) > 4 && <Badge variant="default">+{item.classIds.length - 4}</Badge>}
          {!item.classIds?.length && <span className="text-xs text-slate-400">Unassigned</span>}
        </div>
      ),
    },
    {
      key: "teacherId",
      header: "Lead Teacher",
      render: (item: any) =>
        item.teacherId ? (
          <span className="font-medium text-slate-800">
            {item.teacherId.firstName} {item.teacherId.lastName}
          </span>
        ) : (
          <Badge variant="warning">Unassigned</Badge>
        ),
    },
    {
      key: "actions",
      header: "",
      render: (item: any) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEdit(item)} title="Edit subject">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteTarget({ type: "subjects", item })}
              title="Delete subject"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const columns = entityTab === "classes" ? classColumns : entityTab === "sections" ? sectionColumns : subjectColumns;

  const submitClass = classForm.handleSubmit((data) =>
    editingItem ? classUpdateMutation.mutate({ id: editingItem._id, data }) : classCreateMutation.mutate(data),
  );
  const submitSection = sectionForm.handleSubmit((data) =>
    editingItem ? sectionUpdateMutation.mutate({ id: editingItem._id, data }) : sectionCreateMutation.mutate(data),
  );
  const submitSubject = subjectForm.handleSubmit((data) =>
    editingItem ? subjectUpdateMutation.mutate({ id: editingItem._id, data }) : subjectCreateMutation.mutate(data),
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Academics · Structure &amp; Governance</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Classes &amp; academics</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Configure grades, sections, curriculum subjects, and inspect live section seat capacity.
          </p>
        </div>
        {canWrite && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add {currentTab.singular}
          </Button>
        )}
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Classes",
            value: classesList.length,
            note: academicSummary.classesWithoutTeacher
              ? `${academicSummary.classesWithoutTeacher} without class teacher`
              : "All have class teachers",
            icon: GraduationCap,
            tone: "bg-primary-50 text-primary-700",
          },
          {
            label: "Sections",
            value: sectionsList.length,
            note: "Active class groupings",
            icon: Layers,
            tone: "bg-sky-50 text-sky-700",
          },
          {
            label: "Subjects",
            value: subjectsList.length,
            note: academicSummary.subjectsWithoutTeacher
              ? `${academicSummary.subjectsWithoutTeacher} unassigned`
              : "Full curriculum coverage",
            icon: BookOpen,
            tone: "bg-emerald-50 text-emerald-700",
          },
          {
            label: "Total Seat Capacity",
            value: academicSummary.totalSeats,
            note: "Combined section/class seats",
            icon: Users,
            tone: "bg-amber-50 text-amber-700",
          },
        ].map(({ label, value, note, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950 tabular-nums">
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

      {/* Tabs */}
      <SegmentedTabs
        items={[
          { value: "classes", label: `Classes (${classesList.length})` },
          { value: "sections", label: `Sections (${sectionsList.length})` },
          { value: "subjects", label: `Subjects (${subjectsList.length})` },
          { value: "overview", label: "Capacity Map" },
        ]}
        value={activeTab}
        onChange={(next) => {
          setActiveTab(next as TabValue);
          setSearch("");
        }}
        className="w-full sm:w-auto"
      />

      {/* CAPACITY MAP TAB */}
      {activeTab === "overview" ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              <h2 className="text-base font-bold text-slate-950">Seat Capacity by Class</h2>
            </div>
            <p className="text-xs text-slate-500">
              Combined seat limits across sections per class. Open the Sections tab and click Capacity to inspect live
              enrollment headcounts.
            </p>
          </CardHeader>
          <CardContent>
            {academicSummary.classCapacityChart.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">No classes configured yet.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={academicSummary.classCapacityChart}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val, _name, item: any) => [
                        `${val} seats (${item?.payload?.sections ?? 0} sections)`,
                        "Capacity",
                      ]}
                    />
                    <Bar dataKey="seats" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-950">Academic Directory</h2>
                <p className="text-xs text-slate-500">
                  Manage {currentTab.label.toLowerCase()}, teacher links, and deletion safeguards.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  aria-label={`Search ${currentTab.label.toLowerCase()}`}
                  placeholder={`Search ${currentTab.label.toLowerCase()}...`}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="w-full sm:w-72"
                  leftIcon={<Search className="h-4 w-4" />}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => query.refetch()}
                  disabled={query.isFetching}
                  aria-label={`Refresh ${currentTab.label.toLowerCase()}`}
                >
                  <RefreshCw className={cn("h-4 w-4", query.isFetching && "animate-spin")} />
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-6" aria-label={`Loading ${currentTab.label.toLowerCase()}`}>
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : query.isError ? (
              <div className="px-6 py-14 text-center">
                <Building2 className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 font-semibold text-rose-700">Unable to load {currentTab.label.toLowerCase()}</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={() => query.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !records.length ? (
              <div className="px-6 py-14 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-900">
                  {search ? `No ${currentTab.label.toLowerCase()} match your search` : `No ${currentTab.label.toLowerCase()} found`}
                </p>
                {!search && canWrite && (
                  <Button className="mt-4" size="sm" onClick={openCreate}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add {currentTab.singular}
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table
                  data={records}
                  columns={columns}
                  keyExtractor={(item) => item._id}
                  onRowClick={canWrite ? openEdit : undefined}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Create / Edit Class, Section, or Subject */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={`${editingItem ? "Edit" : "Add"} ${currentTab.singular}`}
        size="lg"
      >
        {mutationError && (
          <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {getApiErrorMessage(mutationError, `Unable to save ${currentTab.singular.toLowerCase()}.`)}
          </div>
        )}

        {entityTab === "classes" && (
          <form onSubmit={submitClass} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Class Code / Name" {...classForm.register("name")} error={classForm.formState.errors.name?.message} placeholder="10" />
              <Input label="Display Name" {...classForm.register("displayName")} error={classForm.formState.errors.displayName?.message} placeholder="Class 10" />
              <Input label="Room Number" {...classForm.register("roomNumber")} placeholder="Room 204" />
              <Input
                label="Default Capacity"
                type="number"
                {...classForm.register("capacity", { valueAsNumber: true })}
                error={classForm.formState.errors.capacity?.message}
              />
              <Select label="Class Teacher" {...classForm.register("classTeacherId")} className="md:col-span-2">
                <option value="">None</option>
                {activeTeachers.map((t: any) => (
                  <option key={t._id} value={t._id}>
                    {t.firstName} {t.lastName} ({t.employeeId})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={isSaving}>
                {editingItem ? "Update Class" : "Create Class"}
              </Button>
            </div>
          </form>
        )}

        {entityTab === "sections" && (
          <form onSubmit={submitSection} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Section Name" {...sectionForm.register("name")} error={sectionForm.formState.errors.name?.message} placeholder="A" />
              <Select label="Parent Class" {...sectionForm.register("classId")} error={sectionForm.formState.errors.classId?.message}>
                <option value="">Select class...</option>
                {classesList.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.displayName}
                  </option>
                ))}
              </Select>
              <Input
                label="Seat Capacity"
                type="number"
                {...sectionForm.register("capacity", { valueAsNumber: true })}
                error={sectionForm.formState.errors.capacity?.message}
              />
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={isSaving}>
                {editingItem ? "Update Section" : "Create Section"}
              </Button>
            </div>
          </form>
        )}

        {entityTab === "subjects" && (
          <form onSubmit={submitSubject} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Subject Name" {...subjectForm.register("name")} error={subjectForm.formState.errors.name?.message} placeholder="Mathematics" />
              <Input label="Subject Code" {...subjectForm.register("code")} error={subjectForm.formState.errors.code?.message} placeholder="MATH-10" />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Assigned Classes ({selectedSubjectClassIds.length})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    subjectForm.setValue(
                      "classIds",
                      selectedSubjectClassIds.length === classesList.length ? [] : classesList.map((c: any) => c._id),
                      { shouldValidate: true },
                    )
                  }
                  className="text-xs font-semibold text-primary-700 hover:underline"
                >
                  {selectedSubjectClassIds.length === classesList.length ? "Clear All" : "Select All"}
                </button>
              </div>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-3">
                {classesList.map((item: any) => {
                  const active = selectedSubjectClassIds.includes(item._id);
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => toggleSubjectClass(item._id)}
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
                })}
              </div>
              {subjectForm.formState.errors.classIds?.message && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {subjectForm.formState.errors.classIds.message}
                </p>
              )}
            </div>

            <Select label="Lead Subject Teacher (optional)" {...subjectForm.register("teacherId")}>
              <option value="">None</option>
              {activeTeachers.map((t: any) => (
                <option key={t._id} value={t._id}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
            </Select>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" loading={isSaving}>
                {editingItem ? "Update Subject" : "Create Subject"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Section Capacity & Governance Inspector */}
      <Modal
        isOpen={governanceTarget !== null}
        onClose={() => setGovernanceTarget(null)}
        title={
          governanceTarget
            ? `Section Capacity — ${governanceTarget.classId?.displayName || "Class"} · Sec ${governanceTarget.name}`
            : "Section Capacity"
        }
        size="md"
      >
        {governanceTarget && (
          <div className="space-y-4">
            {governanceQuery.isLoading ? (
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            ) : governanceQuery.isError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {getApiErrorMessage(governanceQuery.error, "Unable to load section capacity governance.")}
              </div>
            ) : governanceQuery.data ? (
              (() => {
                const activeCount = Number(governanceQuery.data.activeStudentCount ?? 0);
                const cap = Number(governanceQuery.data.section?.capacity ?? governanceTarget.capacity ?? 0);
                const available = Number(governanceQuery.data.availableCapacity ?? 0);
                const utilPct = cap > 0 ? Math.min(100, Math.round((activeCount / cap) * 100)) : 0;
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">Enrolled</p>
                        <p className="mt-1 text-xl font-bold text-slate-950">{activeCount}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">Seat Limit</p>
                        <p className="mt-1 text-xl font-bold text-slate-950">{cap}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-[11px] font-semibold uppercase text-emerald-700">Available</p>
                        <p className="mt-1 text-xl font-bold text-emerald-700">{available}</p>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-600">Seat Utilization</span>
                        <span className="font-bold text-slate-900">{utilPct}%</span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            utilPct >= 95 ? "bg-rose-500" : utilPct >= 80 ? "bg-amber-500" : "bg-emerald-500",
                          )}
                          style={{ width: `${utilPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        )}
      </Modal>

      {/* Modal: Confirm Delete Academic Item */}
      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.type.slice(0, -1) ?? "Item"}`}
        size="sm"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Deletion is automatically blocked by server governance if active students, sections, exams, homework, or
                timetable slots reference this record.
              </span>
            </div>
            <p className="text-sm text-slate-600">
              Delete{" "}
              <strong>{deleteTarget.item.displayName || deleteTarget.item.name}</strong>?
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate({ type: deleteTarget.type, id: deleteTarget.item._id })}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
