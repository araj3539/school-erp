import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FileText,
  Megaphone,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ErrorState } from "../components/ui/ErrorState";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  classifyNoticeStatus,
  formatNoticeAudienceLabel,
  summarizeNotices,
  toDatetimeLocalValue,
  type NoticeAudience,
  type NoticeLifecycleStatus,
  type NoticePriority,
  type NoticeRecord,
} from "../components/notices/noticeHelpers";
import { loadPages } from "../lib/loadPages";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatDateTime } from "../utils";

function priorityBadge(priority: NoticePriority) {
  if (priority === "urgent") return "danger" as const;
  if (priority === "high") return "warning" as const;
  if (priority === "low") return "secondary" as const;
  return "info" as const;
}

function lifecycleBadge(status: NoticeLifecycleStatus) {
  if (status === "live") return { label: "Live", variant: "success" as const };
  if (status === "scheduled") return { label: "Scheduled", variant: "info" as const };
  return { label: "Expired", variant: "secondary" as const };
}

function extractRefId(value?: string | { _id: string } | null): string {
  if (!value) return "";
  return typeof value === "string" ? value : value._id;
}

export default function NoticesPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);
  const canWrite = hasPermission("notices:write");

  const [activeTab, setActiveTab] = useState("announcements");
  const [reading, setReading] = useState<NoticeRecord | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeRecord | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  // Composer state
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<NoticePriority>("normal");
  const [audience, setAudience] = useState<NoticeAudience>("school");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [category, setCategory] = useState("announcement");

  // Filters
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [audienceFilter, setAudienceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | NoticeLifecycleStatus>("all");

  const { data: classes } = useQuery({
    queryKey: ["classes", "notices"],
    enabled: canWrite,
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const { data: sections } = useQuery({
    queryKey: ["sections", "notices", classId],
    enabled: canWrite && !!classId && audience === "section",
    queryFn: async () => (await api.get(`/academics/sections?classId=${classId}`)).data,
  });

  const { data: noticesData, isLoading, isError, refetch } = useQuery({
    queryKey: ["notices"],
    queryFn: ({ signal }) =>
      loadPages("/notices", new URLSearchParams({ includeUnpublished: String(canWrite) }), signal),
  });

  const { data: templatesData, isLoading: templatesLoading } = useQuery({
    queryKey: ["notification-templates"],
    enabled: canWrite,
    queryFn: async () => (await api.get("/notifications/templates")).data,
  });

  const allNotices = useMemo(() => (noticesData?.data ?? []) as NoticeRecord[], [noticesData?.data]);
  const templates = useMemo(() => (templatesData?.templates ?? []) as any[], [templatesData?.templates]);
  const summary = useMemo(() => summarizeNotices(allNotices), [allNotices]);

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allNotices.filter((item) => {
      const status = classifyNoticeStatus(item);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (priorityFilter !== "all" && item.priority !== priorityFilter) return false;
      if (audienceFilter !== "all" && item.audience !== audienceFilter) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.message} ${formatNoticeAudienceLabel(item)}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allNotices, search, priorityFilter, audienceFilter, statusFilter]);

  const resetComposer = () => {
    setComposerOpen(false);
    setEditingNotice(null);
    setTitle("");
    setMessage("");
    setPriority("normal");
    setAudience("school");
    setClassId("");
    setSectionId("");
    setPublishAt("");
    setExpiresAt("");
    setCategory("announcement");
  };

  const openNewComposer = () => {
    resetComposer();
    setComposerOpen(true);
  };

  const openEditComposer = (notice: NoticeRecord) => {
    setEditingNotice(notice);
    setTitle(notice.title);
    setMessage(notice.message);
    setPriority(notice.priority || "normal");
    setAudience(notice.audience || "school");
    setClassId(extractRefId(notice.classId));
    setSectionId(extractRefId(notice.sectionId));
    setPublishAt(toDatetimeLocalValue(notice.publishAt));
    setExpiresAt(toDatetimeLocalValue(notice.expiresAt));
    setComposerOpen(true);
  };

  const openCloneComposer = (notice: NoticeRecord) => {
    setEditingNotice(null);
    setTitle(`${notice.title} (Copy)`);
    setMessage(notice.message);
    setPriority(notice.priority || "normal");
    setAudience(notice.audience || "school");
    setClassId(extractRefId(notice.classId));
    setSectionId(extractRefId(notice.sectionId));
    setPublishAt("");
    setExpiresAt("");
    setComposerOpen(true);
  };

  const saveNoticeMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      if (editingNotice) {
        return (await api.patch(`/notices/${editingNotice._id}`, payload)).data;
      }
      return (await api.post("/notices", payload)).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notices"] });
      addToast(
        editingNotice ? "Communication updated successfully." : publishAt ? "Communication scheduled." : "Communication published.",
        "success",
      );
      resetComposer();
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save communication."), "error"),
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => (await api.put("/notifications/templates", payload)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notification-templates"] });
      setTemplateModalOpen(false);
      setTemplateName("");
      addToast("Communication template saved.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save template."), "error"),
  });

  const archiveTemplateMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/notifications/templates/${id}`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notification-templates"] });
      addToast("Template archived.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to archive template."), "error"),
  });

  const submitNotice = () => {
    if (!title.trim() || !message.trim()) return;
    if (audience !== "school" && !classId) return;
    if (audience === "section" && !sectionId) return;

    const payload: Record<string, unknown> = {
      title: title.trim(),
      message: message.trim(),
      priority,
      audience,
    };
    if (audience !== "school") payload.classId = classId;
    if (audience === "section") payload.sectionId = sectionId;
    if (publishAt) payload.publishAt = new Date(publishAt).toISOString();
    if (expiresAt) payload.expiresAt = new Date(expiresAt).toISOString();

    saveNoticeMutation.mutate(payload);
  };

  const applyTemplate = (template: any) => {
    setTitle(template.subject || template.name);
    setMessage(template.body || "");
    setCategory(template.category || "announcement");
    if (!composerOpen) {
      setEditingNotice(null);
      setComposerOpen(true);
    }
    addToast(`Applied template "${template.name}".`, "info");
  };

  const saveTemplate = () => {
    if (!templateName.trim() || !message.trim()) return;
    saveTemplateMutation.mutate({
      name: templateName.trim(),
      category,
      subject: title.trim() || undefined,
      body: message.trim(),
      channels: ["in_app"],
    });
  };

  const copyNoticeText = async (notice: NoticeRecord) => {
    try {
      await navigator.clipboard.writeText(`${notice.title}\n\n${notice.message}`);
      addToast("Notice copied to clipboard.", "success");
    } catch {
      addToast("Could not copy to clipboard.", "error");
    }
  };

  const hasActiveFilters = Boolean(search || priorityFilter !== "all" || audienceFilter !== "all" || statusFilter !== "all");

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Communications · Broadcast Studio</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Notice board</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Publish targeted announcements, schedule future broadcasts, edit live notices, and manage reusable message
            templates.
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setActiveTab("templates")}>
              <Sparkles className="mr-1.5 h-4 w-4" />
              Templates ({templates.length})
            </Button>
            <Button size="sm" onClick={openNewComposer}>
              <Plus className="mr-1.5 h-4 w-4" />
              New communication
            </Button>
          </div>
        )}
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Notices", value: summary.total, note: `${summary.urgentOrHigh} high/urgent priority`, icon: Megaphone, tone: "bg-slate-100 text-slate-700" },
          { label: "Live Now", value: summary.live, note: "Visible to target audiences", icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700" },
          { label: "Scheduled", value: summary.scheduled, note: "Queued for future publish", icon: CalendarClock, tone: "bg-sky-50 text-sky-700" },
          { label: "Templates", value: templates.length, note: "Reusable broadcast formats", icon: FileText, tone: "bg-primary-50 text-primary-700" },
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

      {/* Tabs */}
      {canWrite && (
        <SegmentedTabs
          items={[
            { value: "announcements", label: `Announcements (${allNotices.length})` },
            { value: "templates", label: `Template Library (${templates.length})` },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          className="w-full sm:w-auto"
        />
      )}

      {/* TAB 1: ANNOUNCEMENTS */}
      {activeTab === "announcements" && (
        <Card className="overflow-hidden">
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <Input
                  aria-label="Search communications"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search notice title, message, or target class..."
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <Select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="sm:w-40"
                >
                  <option value="all">All priorities</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </Select>
                <Select
                  aria-label="Filter by audience"
                  value={audienceFilter}
                  onChange={(e) => setAudienceFilter(e.target.value)}
                  className="sm:w-40"
                >
                  <option value="all">All audiences</option>
                  <option value="school">Entire school</option>
                  <option value="class">Class</option>
                  <option value="section">Section</option>
                </Select>
                {hasActiveFilters && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearch("");
                      setPriorityFilter("all");
                      setAudienceFilter("all");
                      setStatusFilter("all");
                    }}
                  >
                    <X className="mr-1 h-4 w-4" />
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["all", "live", "scheduled", "expired"] as const).map((st) => {
                const count =
                  st === "all"
                    ? summary.total
                    : st === "live"
                      ? summary.live
                      : st === "scheduled"
                        ? summary.scheduled
                        : summary.expired;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
                      statusFilter === st
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {st} ({count})
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {isError ? (
              <div className="p-6">
                <ErrorState message="Unable to load notices." onRetry={() => refetch()} />
              </div>
            ) : isLoading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : !filteredNotices.length ? (
              <div className="px-6 py-14 text-center">
                <BellRing className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">No communications match these filters</p>
                <p className="mt-1 text-xs text-slate-500">Adjust filters or publish a new school announcement.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">Communication</th>
                      <th className="px-4 py-3">Priority & State</th>
                      <th className="px-4 py-3">Target Audience</th>
                      <th className="px-4 py-3">Schedule Window</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredNotices.map((item) => {
                      const status = classifyNoticeStatus(item);
                      const statusMeta = lifecycleBadge(status);
                      return (
                        <tr key={item._id} className="hover:bg-slate-50/70">
                          <td className="max-w-md px-5 py-3.5">
                            <button
                              type="button"
                              onClick={() => setReading(item)}
                              className="text-left text-sm font-bold text-primary-800 hover:underline"
                            >
                              {item.title}
                            </button>
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.message}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge variant={priorityBadge(item.priority)} className="capitalize">
                                {item.priority}
                              </Badge>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant="secondary">{formatNoticeAudienceLabel(item)}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                            <p>{item.publishAt ? formatDateTime(item.publishAt) : "Immediate"}</p>
                            <p className="text-[11px] text-slate-400">
                              {item.expiresAt ? `Expires ${formatDateTime(item.expiresAt)}` : "No expiry"}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1">
                              <Button size="sm" variant="ghost" onClick={() => setReading(item)} title="Read full notice">
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              {canWrite && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openEditComposer(item)}
                                    title="Edit notice"
                                  >
                                    <Edit3 className="mr-1 h-3.5 w-3.5" />
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openCloneComposer(item)}
                                    title="Duplicate into composer"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: TEMPLATE LIBRARY */}
      {activeTab === "templates" && canWrite && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-950">Reusable Template Library</h2>
              <p className="text-xs text-slate-500">
                Apply approved message templates to speed up recurring parent and school broadcasts.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setTemplateName("");
                setTitle("");
                setMessage("");
                setCategory("announcement");
                setTemplateModalOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New Template
            </Button>
          </CardHeader>
          <CardContent>
            {templatesLoading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />
                ))}
              </div>
            ) : !templates.length ? (
              <div className="py-12 text-center">
                <Sparkles className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">No saved templates yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Save your frequently sent notices (holidays, PTM reminders, fee alerts) as templates.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {templates.map((tpl: any) => (
                  <div
                    key={tpl._id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/40 p-4 transition hover:border-slate-300 hover:bg-white"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-950">{tpl.name}</h3>
                        <Badge variant="info" className="capitalize">
                          {tpl.category || "announcement"}
                        </Badge>
                      </div>
                      {tpl.subject && <p className="mt-1.5 text-xs font-semibold text-slate-700">{tpl.subject}</p>}
                      <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-600">{tpl.body}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <Button size="sm" variant="outline" onClick={() => applyTemplate(tpl)}>
                        <Sparkles className="mr-1 h-3.5 w-3.5" />
                        Use Template
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={archiveTemplateMutation.isPending}
                        onClick={() => archiveTemplateMutation.mutate(tpl._id)}
                        title="Archive template"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Reader Modal */}
      <Modal isOpen={!!reading} onClose={() => setReading(null)} title={reading?.title || "Notice"} size="md">
        {reading && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={priorityBadge(reading.priority)} className="capitalize">
                {reading.priority} priority
              </Badge>
              <Badge variant={lifecycleBadge(classifyNoticeStatus(reading)).variant}>
                {lifecycleBadge(classifyNoticeStatus(reading)).label}
              </Badge>
              <Badge variant="secondary">{formatNoticeAudienceLabel(reading)}</Badge>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800">{reading.message}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Published: {reading.publishAt ? formatDateTime(reading.publishAt) : "Immediately"}</span>
              <span>{reading.expiresAt ? `Expires: ${formatDateTime(reading.expiresAt)}` : "Never expires"}</span>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Button size="sm" variant="outline" onClick={() => copyNoticeText(reading)}>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copy Text
              </Button>
              {canWrite && (
                <Button
                  size="sm"
                  onClick={() => {
                    const target = reading;
                    setReading(null);
                    openEditComposer(target);
                  }}
                >
                  <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                  Edit Notice
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Composer / Editor Modal */}
      <Modal
        isOpen={composerOpen}
        onClose={resetComposer}
        title={editingNotice ? `Edit Communication — ${editingNotice.title}` : "New Communication"}
        size="lg"
      >
        <div className="space-y-4">
          {!editingNotice && templates.length > 0 && (
            <div className="rounded-xl border border-dashed border-primary-200 bg-primary-50/40 p-3.5">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700">
                <Sparkles className="h-3.5 w-3.5" />
                Quick-Fill from Saved Template
              </div>
              <Select
                aria-label="Choose a saved template"
                value=""
                onChange={(e) => {
                  const found = templates.find((t: any) => t._id === e.target.value);
                  if (found) applyTemplate(found);
                }}
              >
                <option value="">Choose a template...</option>
                {templates.map((t: any) => (
                  <option key={t._id} value={t._id}>
                    {t.name} · {t.category}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Parent meeting on Friday"
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as NoticePriority)}
            >
              <option value="normal">Normal</option>
              <option value="low">Low</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
            <Select
              label="Audience"
              value={audience}
              onChange={(e) => {
                setAudience(e.target.value as NoticeAudience);
                setClassId("");
                setSectionId("");
              }}
            >
              <option value="school">Entire school</option>
              <option value="class">Specific class</option>
              <option value="section">Specific section</option>
            </Select>
            {audience !== "school" && (
              <Select
                label="Class"
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionId("");
                }}
              >
                <option value="">Select class</option>
                {classes?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.displayName || item.name}
                  </option>
                ))}
              </Select>
            )}
            {audience === "section" && (
              <Select
                label="Section"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                disabled={!classId}
              >
                <option value="">Select section</option>
                {sections?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            )}
            <Input
              label="Publish At (optional)"
              type="datetime-local"
              value={publishAt}
              onChange={(e) => setPublishAt(e.target.value)}
            />
            <Input
              label="Expires At (optional)"
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="label mb-0" htmlFor="notice-message-body">
                Message
              </label>
              <span className="text-[11px] font-medium text-slate-400">{message.length} characters</span>
            </div>
            <textarea
              id="notice-message-body"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write the full announcement with dates, timings, and any parent instructions..."
              className="input h-auto py-2.5"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={!message.trim()}
              onClick={() => setTemplateModalOpen(true)}
            >
              Save as Template
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={resetComposer}>
                Cancel
              </Button>
              <Button
                loading={saveNoticeMutation.isPending}
                disabled={
                  !title.trim() ||
                  !message.trim() ||
                  (audience !== "school" && !classId) ||
                  (audience === "section" && !sectionId)
                }
                onClick={submitNotice}
              >
                <Save className="mr-1.5 h-4 w-4" />
                {editingNotice
                  ? "Save Changes"
                  : publishAt
                    ? "Schedule Communication"
                    : "Publish Communication"}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Save Template Modal */}
      <Modal
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Save Communication Template"
        size="md"
      >
        <div className="space-y-4">
          <Input
            label="Template Name"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Monthly attendance reminder"
          />
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="announcement">Announcement</option>
            <option value="attendance">Attendance</option>
            <option value="homework">Homework</option>
            <option value="result">Result</option>
            <option value="fee">Fee</option>
          </Select>
          {!composerOpen && (
            <>
              <Input
                label="Default Subject / Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Reminder title..."
              />
              <div>
                <label className="label" htmlFor="template-body">
                  Template Body
                </label>
                <textarea
                  id="template-body"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Reusable body text..."
                  className="input h-auto py-2.5"
                />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={saveTemplateMutation.isPending}
              disabled={!templateName.trim() || !message.trim()}
              onClick={saveTemplate}
            >
              Save Template
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
