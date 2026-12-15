export type HomeworkDueState = "overdue" | "due_today" | "due_soon" | "upcoming";

export interface HomeworkAttachment {
  _id: string;
  name: string;
  size?: number;
  mimeType?: string;
  uploadedAt?: string;
}

export interface HomeworkItem {
  _id: string;
  title: string;
  description?: string;
  classId?: string | { _id: string; displayName?: string; name?: string };
  sectionId?: string | { _id: string; name?: string } | null;
  subjectId?: string | { _id: string; name?: string; code?: string };
  academicYearId?: string | { _id: string; name?: string };
  assignedDate: string;
  dueDate: string;
  attachments?: HomeworkAttachment[];
  createdBy?: string | { _id: string; email?: string };
}

function parseDateOnlyUtc(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  return Date.UTC(Number(y), Number(m) - 1, Number(d));
}

export function classifyHomeworkDueState(dueDate: string, todayIso: string): HomeworkDueState {
  const dueMs = parseDateOnlyUtc(dueDate);
  const todayMs = parseDateOnlyUtc(todayIso);
  if (dueMs === null || todayMs === null) return "upcoming";
  const diffDays = Math.round((dueMs - todayMs) / 86_400_000);
  if (diffDays < 0) return "overdue";
  if (diffDays === 0) return "due_today";
  if (diffDays <= 3) return "due_soon";
  return "upcoming";
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function summarizeHomework(items: HomeworkItem[], todayIso: string) {
  let overdue = 0;
  let dueToday = 0;
  let dueSoon = 0;
  let withAttachments = 0;
  const bySubjectMap = new Map<string, number>();
  const byClassMap = new Map<string, number>();

  for (const item of items) {
    const state = classifyHomeworkDueState(item.dueDate, todayIso);
    if (state === "overdue") overdue += 1;
    else if (state === "due_today") dueToday += 1;
    else if (state === "due_soon") dueSoon += 1;

    if ((item.attachments?.length ?? 0) > 0) withAttachments += 1;

    const subjectName =
      typeof item.subjectId === "object" && item.subjectId?.name ? item.subjectId.name : "Unassigned";
    bySubjectMap.set(subjectName, (bySubjectMap.get(subjectName) ?? 0) + 1);

    const className =
      typeof item.classId === "object"
        ? item.classId?.displayName || item.classId?.name || "Class"
        : "Class";
    byClassMap.set(className, (byClassMap.get(className) ?? 0) + 1);
  }

  const bySubject = Array.from(bySubjectMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const byClass = Array.from(byClassMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: items.length,
    overdue,
    dueToday,
    dueSoon,
    urgentCount: dueToday + dueSoon,
    withAttachments,
    bySubject,
    byClass,
  };
}

function escapeCsvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function homeworkListToCsv(items: HomeworkItem[], todayIso: string): string {
  const headers = ["Title", "Class", "Section", "Subject", "Assigned Date", "Due Date", "Due Status", "Attachments"];
  const rows = items.map((item) => {
    const cls = typeof item.classId === "object" ? item.classId?.displayName || item.classId?.name || "-" : "-";
    const sec = typeof item.sectionId === "object" && item.sectionId?.name ? item.sectionId.name : "All";
    const sub = typeof item.subjectId === "object" ? item.subjectId?.name || "-" : "-";
    const state = classifyHomeworkDueState(item.dueDate, todayIso).replace(/_/g, " ");
    return [
      item.title,
      cls,
      sec,
      sub,
      item.assignedDate,
      item.dueDate,
      state,
      item.attachments?.length ?? 0,
    ];
  });
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}
