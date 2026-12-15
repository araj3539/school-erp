export type NoticePriority = "urgent" | "high" | "normal" | "low";
export type NoticeAudience = "school" | "class" | "section";
export type NoticeLifecycleStatus = "live" | "scheduled" | "expired";

export interface NoticeRecord {
  _id: string;
  title: string;
  message: string;
  priority: NoticePriority;
  audience: NoticeAudience;
  classId?: string | { _id: string; displayName?: string; name?: string };
  sectionId?: string | { _id: string; name?: string };
  publishAt?: string;
  expiresAt?: string;
  createdBy?: string | { _id: string; email?: string };
  createdAt?: string;
}

export function classifyNoticeStatus(
  notice: Pick<NoticeRecord, "publishAt" | "expiresAt">,
  now: Date = new Date(),
): NoticeLifecycleStatus {
  const nowMs = now.getTime();
  if (notice.publishAt) {
    const pubMs = new Date(notice.publishAt).getTime();
    if (!Number.isNaN(pubMs) && pubMs > nowMs) return "scheduled";
  }
  if (notice.expiresAt) {
    const expMs = new Date(notice.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= nowMs) return "expired";
  }
  return "live";
}

export function formatNoticeAudienceLabel(notice: Pick<NoticeRecord, "audience" | "classId" | "sectionId">): string {
  if (notice.audience === "school") return "Entire School";
  const className =
    typeof notice.classId === "object"
      ? notice.classId?.displayName || notice.classId?.name || "Class"
      : "Class";
  if (notice.audience === "class") return className;
  const sectionName = typeof notice.sectionId === "object" ? notice.sectionId?.name : "";
  return sectionName ? `${className} · Sec ${sectionName}` : `${className} · Section`;
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function summarizeNotices(notices: NoticeRecord[], now: Date = new Date()) {
  let live = 0;
  let scheduled = 0;
  let expired = 0;
  let urgentOrHigh = 0;

  for (const notice of notices) {
    const status = classifyNoticeStatus(notice, now);
    if (status === "live") live += 1;
    else if (status === "scheduled") scheduled += 1;
    else expired += 1;

    if (notice.priority === "urgent" || notice.priority === "high") {
      urgentOrHigh += 1;
    }
  }

  return {
    total: notices.length,
    live,
    scheduled,
    expired,
    urgentOrHigh,
  };
}
