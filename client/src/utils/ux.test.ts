import { describe, expect, it } from "vitest";
import { getPageTitle } from "../hooks/useDocumentTitle";
import { useUIStore } from "../store/uiStore";

describe("Frontend UX helpers", () => {
  it("resolves human-friendly page titles for newly wired workspace routes", () => {
    expect(getPageTitle("/dashboard")).toBe("Dashboard");
    expect(getPageTitle("/fee-operations")).toBe("Fee Operations");
    expect(getPageTitle("/payment-allocation")).toBe("Manual Payment Allocation");
    expect(getPageTitle("/admissions/enquiries")).toBe("Admission Enquiries");
    expect(getPageTitle("/ptm")).toBe("PTM Management");
    expect(getPageTitle("/behaviour")).toBe("Student Behaviour");
    expect(getPageTitle("/parent-workspace")).toBe("Family Workspace");
  });

  it("toggles command palette state cleanly in UI store", () => {
    useUIStore.setState({ commandPaletteOpen: false });
    useUIStore.getState().toggleCommandPalette();
    expect(useUIStore.getState().commandPaletteOpen).toBe(true);
    useUIStore.getState().setCommandPaletteOpen(false);
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });
});
