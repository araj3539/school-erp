export type PeriodLiveState = "completed" | "current" | "upcoming";

export function parseClockMinutes(clock?: string | null): number | null {
  if (!clock) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function classifyPeriodState(
  startTime?: string | null,
  endTime?: string | null,
  nowMinutes?: number,
): PeriodLiveState {
  const start = parseClockMinutes(startTime);
  const end = parseClockMinutes(endTime);
  if (start === null || end === null) return "upcoming";
  const current =
    nowMinutes ?? (() => {
      const now = new Date();
      return now.getHours() * 60 + now.getMinutes();
    })();
  if (current >= end) return "completed";
  if (current >= start && current < end) return "current";
  return "upcoming";
}

export function getTimeOfDayGreeting(hour: number = new Date().getHours()): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function todayIsoWeekday(date: Date = new Date()): number {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}

export interface PortalResultLike {
  _id: string;
  examName?: string;
  percentage: number;
  obtainedMarks?: number;
  totalMarks?: number;
  grade?: string;
  outcome?: string;
  result?: string;
  publishedAt?: string | null;
}

export function summarizePortalResults(results: PortalResultLike[]) {
  const count = results.length;
  if (!count) {
    return {
      count: 0,
      averagePercentage: 0,
      bestPercentage: 0,
      passCount: 0,
      trend: [] as Array<{ label: string; percentage: number; grade: string }>,
    };
  }

  let totalPct = 0;
  let bestPct = 0;
  let passCount = 0;

  for (const item of results) {
    const pct = Number(item.percentage || 0);
    totalPct += pct;
    if (pct > bestPct) bestPct = pct;
    const outcome = (item.outcome ?? item.result ?? "").toLowerCase();
    if (outcome === "pass") passCount += 1;
  }

  const trend = [...results]
    .reverse()
    .map((item, idx) => ({
      label: item.examName || `Exam ${idx + 1}`,
      percentage: Number(item.percentage || 0),
      grade: item.grade || "—",
    }));

  return {
    count,
    averagePercentage: Math.round((totalPct / count) * 10) / 10,
    bestPercentage: Math.round(bestPct * 10) / 10,
    passCount,
    trend,
  };
}

export function computeFeePaymentProgress(totalDue?: number, paid?: number) {
  const due = Math.max(0, Number(totalDue || 0));
  const paidAmt = Math.max(0, Number(paid || 0));
  if (due === 0) return { percentPaid: paidAmt > 0 ? 100 : 0, isSettled: true };
  const percentPaid = Math.min(100, Math.round((paidAmt / due) * 100));
  return { percentPaid, isSettled: paidAmt >= due };
}

export function computeAttendanceHealth(rate: number | null | undefined): {
  label: string;
  variant: "success" | "warning" | "danger" | "secondary";
} {
  if (rate === null || rate === undefined) {
    return { label: "No data", variant: "secondary" };
  }
  if (rate >= 85) return { label: "Excellent", variant: "success" };
  if (rate >= 75) return { label: "On track", variant: "warning" };
  return { label: "Below 75% target", variant: "danger" };
}
