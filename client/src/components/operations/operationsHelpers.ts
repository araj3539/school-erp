function csvCell(value: string | number | null | undefined): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export interface StaffRecordLike {
  _id: string;
  employeeId?: string;
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
  employmentType: string;
  joiningDate?: string;
  salary?: number;
  status: string;
}

export function summarizeStaff(records: StaffRecordLike[]) {
  const byDept = new Map<string, number>();
  const byType: Record<string, number> = { full_time: 0, part_time: 0, contract: 0 };
  let active = 0;
  let onLeave = 0;
  let inactive = 0;
  let totalPayroll = 0;
  let hasSalaryData = false;

  for (const r of records) {
    if (r.status === "active") active += 1;
    else if (r.status === "on_leave") onLeave += 1;
    else inactive += 1;

    const dept = r.department?.trim() || "General";
    byDept.set(dept, (byDept.get(dept) ?? 0) + 1);

    if (r.employmentType in byType) byType[r.employmentType] += 1;
    if (typeof r.salary === "number") {
      hasSalaryData = true;
      totalPayroll += r.salary;
    }
  }

  const departmentChart = Array.from(byDept.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    total: records.length,
    active,
    onLeave,
    inactive,
    totalPayroll,
    hasSalaryData,
    byType,
    departmentChart,
  };
}

export function staffToCsv(records: StaffRecordLike[], includeSalary = false): string {
  const headers = [
    "Employee ID",
    "Name",
    "Email",
    "Phone",
    "Department",
    "Designation",
    "Employment Type",
    "Joining Date",
    "Status",
    ...(includeSalary ? ["Salary"] : []),
  ];
  const rows = records.map((r) => [
    r.employeeId || "",
    `${r.firstName} ${r.lastName || ""}`.trim(),
    r.email,
    r.phone || "",
    r.department,
    r.designation,
    r.employmentType,
    r.joiningDate ? String(r.joiningDate).slice(0, 10) : "",
    r.status,
    ...(includeSalary ? [r.salary ?? 0] : []),
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export interface LibraryBookLike {
  _id: string;
  title: string;
  author: string;
  isbn?: string;
  category?: string;
  shelfLocation?: string;
  status: string;
}

export interface LibraryCopyLike {
  _id: string;
  accessionNo: string;
  status: string;
  bookId?: string | { _id: string; title?: string; author?: string };
}

export interface LibraryLoanLike {
  _id: string;
  borrowerType: string;
  borrowerId: string;
  status: string;
  dueAt: string;
  returnedAt?: string;
  fineAmount?: number;
  dailyFineRate?: number;
}

export function summarizeLibrary(
  books: LibraryBookLike[],
  copies: LibraryCopyLike[],
  loans: LibraryLoanLike[],
  nowMs = Date.now(),
) {
  const activeBooks = books.filter((b) => b.status === "active").length;
  const copyCounts = { available: 0, issued: 0, damaged: 0, lost: 0, retired: 0 };
  for (const c of copies) {
    if (c.status in copyCounts) {
      copyCounts[c.status as keyof typeof copyCounts] += 1;
    }
  }

  let activeLoans = 0;
  let overdueLoans = 0;
  let totalFinesCollected = 0;
  for (const loan of loans) {
    totalFinesCollected += Number(loan.fineAmount || 0);
    if (loan.status === "returned") continue;
    const isOverdue = loan.status === "overdue" || new Date(loan.dueAt).getTime() < nowMs;
    if (isOverdue) overdueLoans += 1;
    else activeLoans += 1;
  }

  const categoryMap = new Map<string, number>();
  for (const b of books) {
    const cat = b.category?.trim() || "Uncategorized";
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
  }
  const categoryChart = Array.from(categoryMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const usableCopies = copyCounts.available + copyCounts.issued;
  const utilizationRate = usableCopies > 0 ? Math.round((copyCounts.issued / usableCopies) * 100) : 0;

  return {
    activeBooks,
    totalCopies: copies.length,
    copyCounts,
    activeLoans,
    overdueLoans,
    totalFinesCollected,
    utilizationRate,
    categoryChart,
  };
}

export function libraryBooksToCsv(books: LibraryBookLike[]): string {
  const headers = ["Title", "Author", "ISBN", "Category", "Shelf Location", "Status"];
  const rows = books.map((b) => [
    b.title,
    b.author,
    b.isbn || "",
    b.category || "",
    b.shelfLocation || "",
    b.status,
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export interface TransportRouteLike {
  _id: string;
  name: string;
  code: string;
  status: string;
}

export interface TransportVehicleLike {
  _id: string;
  registrationNo: string;
  vehicleType: string;
  capacity: number;
  allocatedSeats: number;
  status: string;
}

export interface TransportAllocationLike {
  _id: string;
  status: string;
  routeId?: string | { _id: string; name?: string; code?: string };
  vehicleId?: string | { _id: string; registrationNo?: string; capacity?: number };
}

export function summarizeTransport(
  routes: TransportRouteLike[],
  vehicles: TransportVehicleLike[],
  allocations: TransportAllocationLike[],
) {
  const activeRoutes = routes.filter((r) => r.status === "active").length;
  const activeVehicles = vehicles.filter((v) => v.status === "active");
  const totalCapacity = activeVehicles.reduce((sum, v) => sum + Number(v.capacity || 0), 0);
  const totalAllocated = activeVehicles.reduce((sum, v) => sum + Number(v.allocatedSeats || 0), 0);
  const seatUtilizationPct = totalCapacity > 0 ? Math.round((totalAllocated / totalCapacity) * 100) : 0;
  const activeAllocations = allocations.filter((a) => a.status === "active").length;

  const fleetChart = activeVehicles.slice(0, 10).map((v) => ({
    name: v.registrationNo,
    allocated: Number(v.allocatedSeats || 0),
    available: Math.max(0, Number(v.capacity || 0) - Number(v.allocatedSeats || 0)),
    capacity: Number(v.capacity || 0),
  }));

  return {
    activeRoutes,
    activeVehiclesCount: activeVehicles.length,
    totalCapacity,
    totalAllocated,
    availableSeats: Math.max(0, totalCapacity - totalAllocated),
    seatUtilizationPct,
    activeAllocations,
    fleetChart,
  };
}

export function transportFleetToCsv(vehicles: TransportVehicleLike[]): string {
  const headers = ["Registration No", "Vehicle Type", "Capacity", "Allocated Seats", "Available Seats", "Status"];
  const rows = vehicles.map((v) => [
    v.registrationNo,
    v.vehicleType,
    v.capacity,
    v.allocatedSeats,
    Math.max(0, v.capacity - v.allocatedSeats),
    v.status,
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export interface InventoryItemLike {
  _id: string;
  itemCode: string;
  name: string;
  category?: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  status: string;
}

export interface InventoryMovementLike {
  _id: string;
  type: string;
  quantity: number;
  resultingQuantity?: number;
  reason?: string;
  createdAt?: string;
}

export function classifyStockHealth(quantity: number, reorderLevel: number): "out" | "low" | "healthy" {
  if (quantity <= 0) return "out";
  if (quantity <= reorderLevel) return "low";
  return "healthy";
}

export function summarizeInventory(items: InventoryItemLike[], movements: InventoryMovementLike[]) {
  const activeItems = items.filter((i) => i.status === "active");
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of activeItems) {
    const qty = Number(item.quantity || 0);
    const reorder = Number(item.reorderLevel || 0);
    totalUnits += qty;
    const health = classifyStockHealth(qty, reorder);
    if (health === "out") outOfStockCount += 1;
    else if (health === "low") lowStockCount += 1;
  }

  let stockInUnits = 0;
  let stockOutUnits = 0;
  for (const m of movements) {
    if (m.type === "stock_in") stockInUnits += Number(m.quantity || 0);
    else if (m.type === "stock_out") stockOutUnits += Number(m.quantity || 0);
  }

  const stockChart = activeItems
    .slice()
    .sort((a, b) => a.quantity - a.reorderLevel - (b.quantity - b.reorderLevel))
    .slice(0, 8)
    .map((item) => ({
      name: item.name.length > 14 ? `${item.name.slice(0, 13)}…` : item.name,
      quantity: Number(item.quantity || 0),
      reorderLevel: Number(item.reorderLevel || 0),
    }));

  return {
    totalSkus: items.length,
    activeSkus: activeItems.length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    attentionCount: lowStockCount + outOfStockCount,
    stockInUnits,
    stockOutUnits,
    stockChart,
  };
}

export function inventoryToCsv(items: InventoryItemLike[]): string {
  const headers = ["Item Code", "Name", "Category", "Quantity", "Unit", "Reorder Level", "Health", "Status"];
  const rows = items.map((i) => [
    i.itemCode,
    i.name,
    i.category || "",
    i.quantity,
    i.unit,
    i.reorderLevel,
    classifyStockHealth(i.quantity, i.reorderLevel),
    i.status,
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}
