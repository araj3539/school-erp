import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const APP_NAME = "School ERP";
const PAGE_TITLES: Array<[RegExp, string]> = [
  [/^\/login$/, "Sign In"],
  [/^\/dashboard$/, "Dashboard"],
  [/^\/analytics$/, "Analytics"],
  [/^\/notifications$/, "Notifications"],
  [/^\/students\/at-risk$/, "At-Risk Students"],
  [/^\/admissions\/enquiries$/, "Admission Enquiries"],
  [/^\/behaviour$/, "Student Behaviour"],
  [/^\/ptm$/, "PTM Management"],
  [/^\/students$/, "Students"],
  [/^\/students\/bulk$/, "Student Import & Export"],
  [/^\/students\/[^/]+\/document-recovery$/, "Student Document Recovery"],
  [/^\/students\/[^/]+$/, "Student Details"],
  [/^\/document-recovery$/, "Document Recovery"],
  [/^\/teachers$/, "Teachers"],
  [/^\/teacher-absences$/, "Teacher Absences"],
  [/^\/classes$/, "Classes & Sections"],
  [/^\/attendance$/, "Attendance"],
  [/^\/exams$/, "Exams & Results"],
  [/^\/result-templates$/, "Result Templates"],
  [/^\/homework$/, "Homework"],
  [/^\/notices$/, "Notices"],
  [/^\/timetable$/, "Timetable"],
  [/^\/calendar$/, "School Calendar"],
  [/^\/fees$/, "Fees"],
  [/^\/fee-operations$/, "Fee Operations"],
  [/^\/payment-allocation$/, "Manual Payment Allocation"],
  [/^\/operations$/, "School Operations"],
  [/^\/staff$/, "Staff & HR"],
  [/^\/library$/, "Library"],
  [/^\/transport$/, "Transport"],
  [/^\/inventory$/, "Inventory"],
  [/^\/reports$/, "Reports"],
  [/^\/settings$/, "Settings"],
  [/^\/parent-workspace$/, "Family Workspace"],
  [/^\/teacher-workspace$/, "Teaching Workspace"],
  [/^\/teacher-homework$/, "Teacher Homework"],
  [/^\/student-workspace$/, "Student Workspace"],
  [/^\/portal-attendance$/, "Attendance"],
  [/^\/portal-results$/, "Results"],
  [/^\/portal-fees$/, "Fees"],
  [/^\/portal-timetable$/, "Timetable"],
  [/^\/portal-notices$/, "Notices"],
];
export function getPageTitle(pathname: string): string | null {
  const match = PAGE_TITLES.find(([pattern]) => pattern.test(pathname));
  if (match) return match[1];
  const segment = pathname.split("/").filter(Boolean).pop();
  if (!segment || !/^[a-z]+(?:-[a-z]+)*$/.test(segment)) return null;
  return segment.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
}
export function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const title = getPageTitle(pathname);
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [pathname]);
}
