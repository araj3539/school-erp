import { describe, expect, it } from "vitest";
import {
  classifyHomeworkDueState,
  formatFileSize,
  homeworkListToCsv,
  summarizeHomework,
  type HomeworkItem,
} from "./homeworkHelpers";

describe("homework studio helpers", () => {
  const today = "2026-12-16";

  it("classifies overdue, due_today, due_soon, and upcoming states", () => {
    expect(classifyHomeworkDueState("2026-12-15", today)).toBe("overdue");
    expect(classifyHomeworkDueState("2026-12-16", today)).toBe("due_today");
    expect(classifyHomeworkDueState("2026-12-19", today)).toBe("due_soon");
    expect(classifyHomeworkDueState("2026-12-25", today)).toBe("upcoming");
  });

  it("formats file sizes cleanly", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2_621_440)).toBe("2.50 MB");
    expect(formatFileSize(0)).toBe("—");
  });

  it("summarizes homework workload by subject/class and exports CSV", () => {
    const items: HomeworkItem[] = [
      {
        _id: "h1",
        title: "Trigonometry Sheet",
        classId: { _id: "c1", displayName: "Class 10" },
        sectionId: { _id: "s1", name: "A" },
        subjectId: { _id: "sub1", name: "Mathematics" },
        assignedDate: "2026-12-12",
        dueDate: "2026-12-14",
        attachments: [{ _id: "a1", name: "sheet.pdf", size: 1024 }],
      },
      {
        _id: "h2",
        title: "Quadratic Practice",
        classId: { _id: "c1", displayName: "Class 10" },
        subjectId: { _id: "sub1", name: "Mathematics" },
        assignedDate: "2026-12-15",
        dueDate: "2026-12-16",
        attachments: [],
      },
      {
        _id: "h3",
        title: "Lab Report",
        classId: { _id: "c2", displayName: "Class 9" },
        subjectId: { _id: "sub2", name: "Science" },
        assignedDate: "2026-12-16",
        dueDate: "2026-12-18",
        attachments: [],
      },
    ];

    const summary = summarizeHomework(items, today);
    expect(summary.total).toBe(3);
    expect(summary.overdue).toBe(1);
    expect(summary.dueToday).toBe(1);
    expect(summary.dueSoon).toBe(1);
    expect(summary.urgentCount).toBe(2);
    expect(summary.withAttachments).toBe(1);
    expect(summary.bySubject).toEqual([
      { name: "Mathematics", count: 2 },
      { name: "Science", count: 1 },
    ]);

    const csv = homeworkListToCsv(items, today);
    expect(csv).toContain('"Title","Class","Section","Subject","Assigned Date","Due Date","Due Status","Attachments"');
    expect(csv).toContain('"Trigonometry Sheet","Class 10","A","Mathematics","2026-12-12","2026-12-14","overdue","1"');
  });
});
