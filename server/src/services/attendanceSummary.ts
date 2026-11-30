import { Types } from "mongoose";

export function attendanceCredit(status?: string) {
  if (status === "present" || status === "late") return 1;
  return status === "half_day" ? 0.5 : 0;
}

export function studentAttendanceCredit(rows: { records: { studentId: Types.ObjectId; status: string }[] }[], studentId: Types.ObjectId) {
  return rows.reduce((sum, row) => sum + attendanceCredit(row.records.find(record => record.studentId.equals(studentId))?.status), 0);
}

export const attendanceCreditExpression = (status: string) => ({
  $switch: {
    branches: [
      { case: { $in: [status, ["present", "late"]] }, then: 1 },
      { case: { $eq: [status, "half_day"] }, then: 0.5 }
    ],
    default: 0
  }
});
