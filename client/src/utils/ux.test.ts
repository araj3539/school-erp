import { describe, expect, it } from "vitest";
import { getPageTitle } from "../hooks/useDocumentTitle";
import { useUIStore } from "../store/uiStore";
import { buildCalendarMonthGrid, eventOverlapsDate } from "../components/settings/calendarHelpers";

describe("Frontend UX helpers", () => {
  it("resolves human-friendly page titles for newly wired workspace routes", () => {
    expect(getPageTitle("/dashboard")).toBe("Dashboard");
    expect(getPageTitle("/fee-operations")).toBe("Fee Operations");
    expect(getPageTitle("/payment-allocation")).toBe("Manual Payment Allocation");
    expect(getPageTitle("/admissions/enquiries")).toBe("Admission Enquiries");
    expect(getPageTitle("/ptm")).toBe("PTM Management");
    expect(getPageTitle("/behaviour")).toBe("Student Behaviour");
    expect(getPageTitle("/parent-workspace")).toBe("Family Workspace");
    expect(getPageTitle("/calendar")).toBe("School Calendar");
  });

  it("builds aligned monthly calendar grids and matches multi-day events accurately", () => {
    // December 2026 starts on Tuesday (weekday index 2) and has 31 days -> 35 cells
    const decGrid = buildCalendarMonthGrid(2026, 11);
    expect(decGrid).toHaveLength(35);
    expect(decGrid[0]).toEqual({ isoDate: "2026-11-29", dayNumber: 29, inCurrentMonth: false });
    expect(decGrid[2]).toEqual({ isoDate: "2026-12-01", dayNumber: 1, inCurrentMonth: true });
    expect(decGrid[32]).toEqual({ isoDate: "2026-12-31", dayNumber: 31, inCurrentMonth: true });

    const sampleEvent = { startDate: "2026-12-24T00:00:00.000Z", endDate: "2026-12-26" };
    expect(eventOverlapsDate(sampleEvent, "2026-12-23")).toBe(false);
    expect(eventOverlapsDate(sampleEvent, "2026-12-25")).toBe(true);
    expect(eventOverlapsDate(sampleEvent, "2026-12-27")).toBe(false);
  });

  it("toggles command palette state cleanly in UI store", () => {
    useUIStore.setState({ commandPaletteOpen: false });
    useUIStore.getState().toggleCommandPalette();
    expect(useUIStore.getState().commandPaletteOpen).toBe(true);
    useUIStore.getState().setCommandPaletteOpen(false);
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });
});
