export interface AttendanceReportItem {
  _id: string;
  date: string;
  classId?: { displayName?: string; name?: string };
  sectionId?: { name?: string };
  records?: Array<{ status: string }>;
}

export interface FeeReportItem {
  _id: string;
  totalDue?: number;
  paidAmount?: number;
  balance?: number;
  status?: string;
  studentId?: { firstName?: string; lastName?: string; admissionNo?: string };
  feeStructureId?: { feeType?: string };
}

export function computeAttendanceReportSummary(items: AttendanceReportItem[]) {
  let present = 0;
  let absent = 0;
  let late = 0;
  let halfDay = 0;
  let onLeave = 0;

  const byDateMap = new Map<string, { date: string; present: number; absent: number; total: number }>();

  for (const item of items) {
    const records = item.records ?? [];
    const dateKey = String(item.date).slice(0, 10);
    const bucket = byDateMap.get(dateKey) ?? { date: dateKey, present: 0, absent: 0, total: 0 };

    for (const r of records) {
      bucket.total += 1;
      if (r.status === "present") {
        present += 1;
        bucket.present += 1;
      } else if (r.status === "absent") {
        absent += 1;
        bucket.absent += 1;
      } else if (r.status === "late") {
        late += 1;
        bucket.present += 1;
      } else if (r.status === "half_day") {
        halfDay += 1;
      } else if (r.status === "on_leave") {
        onLeave += 1;
      }
    }
    byDateMap.set(dateKey, bucket);
  }

  const total = present + absent + late + halfDay + onLeave;
  const attended = present + late + halfDay * 0.5;
  const rate = total > 0 ? Math.round((attended / total) * 100) : 0;

  const dailySeries = Array.from(byDateMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      date: entry.date.slice(5),
      fullDate: entry.date,
      present: entry.present,
      absent: entry.absent,
      rate: entry.total > 0 ? Math.round((entry.present / entry.total) * 100) : 0,
    }));

  return { present, absent, late, halfDay, onLeave, total, rate, dailySeries };
}

export function computeFeeReportSummary(items: FeeReportItem[]) {
  let totalDue = 0;
  let paid = 0;
  let balance = 0;
  const statusCounts: Record<string, number> = { paid: 0, partial: 0, pending: 0, overdue: 0, waived: 0 };

  for (const item of items) {
    const due = Number(item.totalDue || 0);
    const paidAmt = Number(item.paidAmount || 0);
    const bal = item.balance !== undefined ? Number(item.balance) : Math.max(0, due - paidAmt);
    totalDue += due;
    paid += paidAmt;
    balance += Math.max(0, bal);
    const status = String(item.status || "pending");
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const collectionRate = totalDue > 0 ? Math.round((paid / totalDue) * 100) : 0;
  return { totalDue, paid, balance, collectionRate, statusCounts };
}

export function getPresetDateRange(preset: "7d" | "30d" | "month", todayIso: string): { start: string; end: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso.trim());
  if (!match) return { start: todayIso, end: todayIso };
  const [, yStr, mStr, dStr] = match;
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const pad = (n: number) => String(n).padStart(2, "0");

  if (preset === "month") {
    return { start: `${y}-${pad(m)}-01`, end: todayIso };
  }
  const offset = preset === "7d" ? -6 : -29;
  const startDt = new Date(Date.UTC(y, m - 1, d + offset));
  return {
    start: `${startDt.getUTCFullYear()}-${pad(startDt.getUTCMonth() + 1)}-${pad(startDt.getUTCDate())}`,
    end: todayIso,
  };
}

export function buildCsvDocument(headers: string[], rows: Array<Array<string | number>>): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [headers, ...rows].map((row) => row.map(esc).join(",")).join("\n");
}
