import { describe, expect, it } from "vitest";
import {
  classifyStockHealth,
  inventoryToCsv,
  libraryBooksToCsv,
  staffToCsv,
  summarizeInventory,
  summarizeLibrary,
  summarizeStaff,
  summarizeTransport,
  transportFleetToCsv,
} from "./operationsHelpers";

describe("operations hub helpers", () => {
  it("summarizes staff headcounts, departments, payroll, and CSV export", () => {
    const records = [
      {
        _id: "s1",
        employeeId: "STF-01",
        firstName: "Asha",
        lastName: "Kumari",
        email: "asha@school.edu",
        department: "Administration",
        designation: "Office Lead",
        employmentType: "full_time",
        salary: 28000,
        status: "active",
      },
      {
        _id: "s2",
        employeeId: "STF-02",
        firstName: "Vikram",
        lastName: "Singh",
        email: "vikram@school.edu",
        department: "Transport",
        designation: "Driver",
        employmentType: "contract",
        salary: 18000,
        status: "on_leave",
      },
    ];

    const summary = summarizeStaff(records);
    expect(summary.total).toBe(2);
    expect(summary.active).toBe(1);
    expect(summary.onLeave).toBe(1);
    expect(summary.totalPayroll).toBe(46000);
    expect(summary.hasSalaryData).toBe(true);
    expect(summary.departmentChart).toHaveLength(2);

    expect(staffToCsv(records, true)).toContain('"STF-01","Asha Kumari","asha@school.edu"');
    expect(staffToCsv(records, true)).toContain('"28000"');
    expect(staffToCsv(records, false)).not.toContain('"Salary"');
  });

  it("summarizes library catalog, copy utilization, overdue loans, and CSV export", () => {
    const now = new Date("2026-12-16T00:00:00.000Z").getTime();
    const books = [
      { _id: "b1", title: "Physics Vol 1", author: "H.C. Verma", category: "Science", status: "active" },
      { _id: "b2", title: "World Atlas", author: "Oxford", category: "Geography", status: "inactive" },
    ];
    const copies = [
      { _id: "c1", accessionNo: "ACC-1", status: "issued" },
      { _id: "c2", accessionNo: "ACC-2", status: "available" },
      { _id: "c3", accessionNo: "ACC-3", status: "damaged" },
    ];
    const loans = [
      { _id: "l1", borrowerType: "student", borrowerId: "st1", status: "active", dueAt: "2026-12-10T00:00:00.000Z", fineAmount: 0 },
      { _id: "l2", borrowerType: "staff", borrowerId: "sf1", status: "returned", dueAt: "2026-12-01T00:00:00.000Z", fineAmount: 25 },
    ];

    const summary = summarizeLibrary(books, copies, loans, now);
    expect(summary.activeBooks).toBe(1);
    expect(summary.totalCopies).toBe(3);
    expect(summary.utilizationRate).toBe(50);
    expect(summary.overdueLoans).toBe(1);
    expect(summary.activeLoans).toBe(0);
    expect(summary.totalFinesCollected).toBe(25);
    expect(libraryBooksToCsv(books)).toContain('"Physics Vol 1","H.C. Verma"');
  });

  it("summarizes transport fleet capacity, seat utilization, and CSV export", () => {
    const routes = [
      { _id: "r1", name: "North Express", code: "RT-01", status: "active" },
      { _id: "r2", name: "Old East", code: "RT-02", status: "inactive" },
    ];
    const vehicles = [
      { _id: "v1", registrationNo: "BR01AB1234", vehicleType: "Bus", capacity: 40, allocatedSeats: 30, status: "active" },
      { _id: "v2", registrationNo: "BR01CD5678", vehicleType: "Van", capacity: 20, allocatedSeats: 0, status: "inactive" },
    ];
    const allocations = [{ _id: "a1", status: "active" }];

    const summary = summarizeTransport(routes, vehicles, allocations);
    expect(summary.activeRoutes).toBe(1);
    expect(summary.activeVehiclesCount).toBe(1);
    expect(summary.totalCapacity).toBe(40);
    expect(summary.totalAllocated).toBe(30);
    expect(summary.availableSeats).toBe(10);
    expect(summary.seatUtilizationPct).toBe(75);
    expect(transportFleetToCsv(vehicles)).toContain('"BR01AB1234","Bus","40","30","10","active"');
  });

  it("classifies inventory stock health, calculates alerts, and exports CSV", () => {
    expect(classifyStockHealth(0, 5)).toBe("out");
    expect(classifyStockHealth(5, 5)).toBe("low");
    expect(classifyStockHealth(12, 5)).toBe("healthy");

    const items = [
      { _id: "i1", itemCode: "CHALK-01", name: "Dustless Chalk", unit: "box", quantity: 3, reorderLevel: 5, status: "active" },
      { _id: "i2", itemCode: "A4-PAPER", name: "A4 Reams", unit: "ream", quantity: 0, reorderLevel: 10, status: "active" },
      { _id: "i3", itemCode: "MARKER-BK", name: "Markers", unit: "pack", quantity: 25, reorderLevel: 5, status: "active" },
    ];
    const movements = [
      { _id: "m1", type: "stock_in", quantity: 30 },
      { _id: "m2", type: "stock_out", quantity: 12 },
    ];

    const summary = summarizeInventory(items, movements);
    expect(summary.totalUnits).toBe(28);
    expect(summary.lowStockCount).toBe(1);
    expect(summary.outOfStockCount).toBe(1);
    expect(summary.attentionCount).toBe(2);
    expect(summary.stockInUnits).toBe(30);
    expect(summary.stockOutUnits).toBe(12);
    expect(inventoryToCsv(items)).toContain('"CHALK-01","Dustless Chalk","","3","box","5","low","active"');
  });
});
