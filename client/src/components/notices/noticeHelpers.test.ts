import { describe, expect, it } from "vitest";
import {
  classifyNoticeStatus,
  formatNoticeAudienceLabel,
  summarizeNotices,
  type NoticeRecord,
} from "./noticeHelpers";

describe("notice studio helpers", () => {
  const now = new Date("2026-12-16T10:00:00.000Z");

  it("classifies live, scheduled, and expired notices accurately", () => {
    expect(
      classifyNoticeStatus(
        { publishAt: "2026-12-15T08:00:00.000Z", expiresAt: "2026-12-20T08:00:00.000Z" },
        now,
      ),
    ).toBe("live");

    expect(
      classifyNoticeStatus({ publishAt: "2026-12-18T08:00:00.000Z" }, now),
    ).toBe("scheduled");

    expect(
      classifyNoticeStatus(
        { publishAt: "2026-12-10T08:00:00.000Z", expiresAt: "2026-12-15T08:00:00.000Z" },
        now,
      ),
    ).toBe("expired");
  });

  it("formats school, class, and section audience labels and summarizes counts", () => {
    const notices: NoticeRecord[] = [
      {
        _id: "1",
        title: "Holiday",
        message: "Closed tomorrow",
        priority: "urgent",
        audience: "school",
        publishAt: "2026-12-15T09:00:00.000Z",
      },
      {
        _id: "2",
        title: "Lab Exam",
        message: "Bring lab coat",
        priority: "high",
        audience: "class",
        classId: { _id: "c1", displayName: "Class 10" },
        publishAt: "2026-12-20T09:00:00.000Z",
      },
      {
        _id: "3",
        title: "Old Reminder",
        message: "Past event",
        priority: "normal",
        audience: "section",
        classId: { _id: "c1", displayName: "Class 10" },
        sectionId: { _id: "s1", name: "A" },
        publishAt: "2026-12-01T09:00:00.000Z",
        expiresAt: "2026-12-10T09:00:00.000Z",
      },
    ];

    expect(formatNoticeAudienceLabel(notices[0])).toBe("Entire School");
    expect(formatNoticeAudienceLabel(notices[1])).toBe("Class 10");
    expect(formatNoticeAudienceLabel(notices[2])).toBe("Class 10 · Sec A");

    expect(summarizeNotices(notices, now)).toEqual({
      total: 3,
      live: 1,
      scheduled: 1,
      expired: 1,
      urgentOrHigh: 2,
    });
  });
});
