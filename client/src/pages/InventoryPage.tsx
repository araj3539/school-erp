import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Boxes,
  Download,
  Edit3,
  History,
  Package,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Table } from "../components/ui/Table";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  classifyStockHealth,
  inventoryToCsv,
  summarizeInventory,
  type InventoryItemLike,
  type InventoryMovementLike,
} from "../components/operations/operationsHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatDateTime, localCalendarDate } from "../utils";

type InventoryTab = "ledger" | "movements" | "analytics";

type ItemFormState = {
  itemCode: string;
  name: string;
  category: string;
  unit: string;
  reorderLevel: string;
  status: "active" | "inactive" | "retired";
};

const emptyItemForm = (): ItemFormState => ({
  itemCode: "",
  name: "",
  category: "",
  unit: "piece",
  reorderLevel: "5",
  status: "active",
});

export default function InventoryPage() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("inventory:write");
  const canDelete = hasPermission("inventory:delete");

  const [activeTab, setActiveTab] = useState<InventoryTab>("ledger");
  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState<"all" | "attention" | "active" | "inactive">("all");
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemLike | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(emptyItemForm());
  const [deleteTarget, setDeleteTarget] = useState<InventoryItemLike | null>(null);

  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementItemId, setMovementItemId] = useState("");
  const [movementType, setMovementType] = useState<"stock_in" | "stock_out" | "adjustment">("stock_in");
  const [movementQty, setMovementQty] = useState("1");
  const [movementReason, setMovementReason] = useState("");

  const itemsQuery = useQuery({
    queryKey: ["inventory-items", search.trim()],
    queryFn: async () => {
      const p = new URLSearchParams({ page: "1", limit: "100" });
      if (search.trim()) p.set("search", search.trim());
      return (await api.get(`/inventory/items?${p}`)).data;
    },
  });

  const movementsQuery = useQuery({
    queryKey: ["inventory-movements"],
    queryFn: async () => (await api.get("/inventory/movements?page=1&limit=100")).data,
  });

  const items = useMemo(() => (itemsQuery.data?.data ?? []) as InventoryItemLike[], [itemsQuery.data?.data]);
  const movements = useMemo(
    () => (movementsQuery.data?.data ?? []) as Array<InventoryMovementLike & { itemId?: { name?: string; itemCode?: string; unit?: string } }>,
    [movementsQuery.data?.data],
  );
  const summary = useMemo(() => summarizeInventory(items, movements), [items, movements]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (healthFilter === "attention") {
        return item.status === "active" && classifyStockHealth(item.quantity, item.reorderLevel) !== "healthy";
      }
      if (healthFilter === "active") return item.status === "active";
      if (healthFilter === "inactive") return item.status !== "active";
      return true;
    });
  }, [items, healthFilter]);

  const createItemMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/inventory/items", payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-items"] });
      closeItemModal();
      addToast("Inventory SKU created.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create inventory item."), "error"),
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.put(`/inventory/items/${id}`, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-items"] });
      closeItemModal();
      addToast("Inventory item updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update inventory item."), "error"),
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/inventory/items/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-items"] });
      setDeleteTarget(null);
      addToast("Inventory item deactivated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to deactivate item while stock remains."), "error"),
  });

  const movementMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/inventory/movements", payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-items"] });
      void qc.invalidateQueries({ queryKey: ["inventory-movements"] });
      setMovementModalOpen(false);
      setMovementQty("1");
      setMovementReason("");
      addToast("Stock movement posted to ledger.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to record stock movement."), "error"),
  });

  function closeItemModal() {
    setItemModalOpen(false);
    setEditingItem(null);
    setItemForm(emptyItemForm());
  }

  const openCreateItem = () => {
    setEditingItem(null);
    setItemForm(emptyItemForm());
    setItemModalOpen(true);
  };

  const openEditItem = (item: InventoryItemLike) => {
    setEditingItem(item);
    setItemForm({
      itemCode: item.itemCode,
      name: item.name,
      category: item.category || "",
      unit: item.unit,
      reorderLevel: String(item.reorderLevel ?? 0),
      status: (item.status as ItemFormState["status"]) || "active",
    });
    setItemModalOpen(true);
  };

  const openMovementFor = (itemId?: string) => {
    setMovementItemId(itemId || items.find((i) => i.status === "active")?._id || "");
    setMovementType("stock_in");
    setMovementQty("1");
    setMovementReason("");
    setMovementModalOpen(true);
  };

  const submitItem = (event: React.FormEvent) => {
    event.preventDefault();
    const payload = {
      itemCode: itemForm.itemCode.trim(),
      name: itemForm.name.trim(),
      category: itemForm.category.trim() || undefined,
      unit: itemForm.unit.trim(),
      reorderLevel: Math.max(0, Number(itemForm.reorderLevel || 0)),
      status: itemForm.status,
    };
    if (editingItem) {
      updateItemMutation.mutate({ id: editingItem._id, payload });
    } else {
      createItemMutation.mutate(payload);
    }
  };

  const submitMovement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!movementItemId) {
      addToast("Select an active inventory item first.", "error");
      return;
    }
    const qty = Number(movementQty);
    if (!Number.isInteger(qty) || qty === 0 || (movementType !== "adjustment" && qty < 0)) {
      addToast(
        movementType === "adjustment"
          ? "Adjustment must be a non-zero integer (positive or negative)."
          : "Quantity must be a positive whole number.",
        "error",
      );
      return;
    }
    movementMutation.mutate({
      itemId: movementItemId,
      type: movementType,
      quantity: qty,
      reason: movementReason.trim() || undefined,
    });
  };

  const exportCsv = () => {
    if (!items.length) return;
    const csv = inventoryToCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory-stock-${localCalendarDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Inventory ledger exported as CSV.", "success");
  };

  const itemColumns = [
    {
      key: "name",
      header: "Item / SKU",
      render: (item: InventoryItemLike) => (
        <div className="min-w-[180px]">
          <p className="font-semibold text-slate-900">{item.name}</p>
          <p className="font-mono text-[11px] text-slate-500">{item.itemCode}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (item: InventoryItemLike) =>
        item.category ? <Badge variant="secondary">{item.category}</Badge> : <span className="text-slate-400">—</span>,
    },
    {
      key: "quantity",
      header: "Stock Health",
      render: (item: InventoryItemLike) => {
        const health = classifyStockHealth(item.quantity, item.reorderLevel);
        const pct = item.reorderLevel > 0 ? Math.min(100, Math.round((item.quantity / (item.reorderLevel * 2)) * 100)) : 100;
        return (
          <div className="min-w-[140px]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-bold text-slate-900">
                {item.quantity} {item.unit}
              </span>
              <Badge variant={health === "out" ? "danger" : health === "low" ? "warning" : "success"}>
                {health === "out" ? "Out" : health === "low" ? "Low" : "OK"}
              </Badge>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={cn(
                  "h-full rounded-full",
                  health === "out" ? "bg-rose-500" : health === "low" ? "bg-amber-500" : "bg-emerald-500",
                )}
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">Reorder at {item.reorderLevel}</p>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (item: InventoryItemLike) => (
        <Badge variant={item.status === "active" ? "success" : "secondary"} className="capitalize">
          {item.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (item: InventoryItemLike) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && item.status === "active" && (
            <Button size="sm" variant="outline" onClick={() => openMovementFor(item._id)}>
              <SlidersHorizontal className="mr-1 h-3.5 w-3.5 text-primary-600" />
              Adjust
            </Button>
          )}
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEditItem(item)} title="Edit SKU">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && item.status === "active" && (
            <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(item)} title="Deactivate SKU">
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const movementColumns = [
    {
      key: "type",
      header: "Movement",
      render: (m: any) => (
        <Badge
          variant={m.type === "stock_in" ? "success" : m.type === "stock_out" ? "danger" : "info"}
          className="gap-1.5 capitalize"
        >
          {m.type === "stock_in" ? (
            <ArrowDownToLine className="h-3 w-3" />
          ) : m.type === "stock_out" ? (
            <ArrowUpFromLine className="h-3 w-3" />
          ) : (
            <SlidersHorizontal className="h-3 w-3" />
          )}
          {String(m.type).replace(/_/g, " ")}
        </Badge>
      ),
    },
    {
      key: "itemId",
      header: "Item",
      render: (m: any) => (
        <div>
          <p className="font-semibold text-slate-900">{m.itemId?.name || "—"}</p>
          <p className="font-mono text-[11px] text-slate-500">{m.itemId?.itemCode || ""}</p>
        </div>
      ),
    },
    {
      key: "quantity",
      header: "Delta",
      render: (m: any) => (
        <span className="font-mono font-bold text-slate-900">
          {m.type === "stock_in" ? `+${m.quantity}` : m.type === "stock_out" ? `-${m.quantity}` : m.quantity}{" "}
          {m.itemId?.unit || ""}
        </span>
      ),
    },
    {
      key: "resultingQuantity",
      header: "New Balance",
      render: (m: any) => <span className="font-mono text-xs font-semibold text-slate-700">{m.resultingQuantity ?? "—"}</span>,
    },
    { key: "reason", header: "Reason", render: (m: any) => m.reason || "—" },
    {
      key: "createdAt",
      header: "Timestamp",
      render: (m: any) => <span className="font-mono text-[11px] text-slate-500">{m.createdAt ? formatDateTime(m.createdAt) : "—"}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Inventory Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8"
      >
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
        </div>
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
              <span className="telemetry-dot" />
              Operations · Supply Telemetry
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />
              <span>
                Inventory{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  Command
                </span>
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Real-time campus supply ledger, low-stock reorder alerts, and atomic stock-in / stock-out movement logs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!items.length}
              onClick={exportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-cyan-300" />
              Export CSV
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  disabled={!items.some((i) => i.status === "active")}
                  onClick={() => openMovementFor()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-500/15 px-4 text-xs font-bold text-cyan-100 backdrop-blur-md transition hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Record Movement
                </button>
                <Button size="sm" onClick={openCreateItem}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Item
                </Button>
              </>
            )}
          </div>
        </div>
      </motion.section>

      {/* Spotlight KPI Deck */}
      <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Active SKUs</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.activeSkus} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{summary.totalSkus} total catalog items</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <Package className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Units on Hand</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.totalUnits} />
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  +{summary.stockInUnits} in / -{summary.stockOutUnits} out
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <Boxes className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Reorder Alerts</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.attentionCount} />
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {summary.outOfStockCount} out · {summary.lowStockCount} low stock
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Ledger Events</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={movements.length} />
                </p>
                <p className="mt-1 text-xs text-slate-500">Audited movements</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <History className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Tabs */}
      <SegmentedTabs
        items={[
          { value: "ledger", label: `Stock Ledger (${items.length})` },
          { value: "movements", label: `Movement Log (${movements.length})` },
          { value: "analytics", label: "Supply Analytics" },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v as InventoryTab)}
        className="w-full sm:w-auto"
      />

      {activeTab === "ledger" && (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Input
                aria-label="Search inventory items"
                placeholder="Search SKU code or item name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                className="sm:w-72"
              />
              <Button variant="outline" size="sm" onClick={() => itemsQuery.refetch()} disabled={itemsQuery.isFetching}>
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", itemsQuery.isFetching && "animate-spin")} />
                Refresh
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${items.length})` },
                  { id: "attention", label: `Low / Out (${summary.attentionCount})` },
                  { id: "active", label: `Active (${summary.activeSkus})` },
                  { id: "inactive", label: `Inactive (${items.length - summary.activeSkus})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setHealthFilter(chip.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                    healthFilter === chip.id
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <Table
              data={filteredItems}
              columns={itemColumns}
              keyExtractor={(item) => item._id}
              onRowClick={canWrite ? openEditItem : undefined}
              isLoading={itemsQuery.isLoading}
              emptyMessage="No inventory items match this view."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "movements" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">Recent Stock Movements</h2>
              <p className="text-xs text-slate-500">Immutable ledger of all stock additions, issues, and adjustments</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => movementsQuery.refetch()} disabled={movementsQuery.isFetching}>
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", movementsQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            <Table
              data={movements}
              columns={movementColumns}
              keyExtractor={(m) => m._id}
              isLoading={movementsQuery.isLoading}
              emptyMessage="No stock movements recorded yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "analytics" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              <h2 className="font-display text-base font-bold text-slate-950">Lowest Buffer Items vs. Reorder Threshold</h2>
            </div>
            <p className="text-xs text-slate-500">
              Items sorted by tightest buffer margin so procurement can prioritize restocking.
            </p>
          </CardHeader>
          <CardContent>
            {summary.stockChart.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">Add active inventory items to visualize buffer health.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.stockChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="quantity" name="Current Stock" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="reorderLevel" name="Reorder Level" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Create / Edit Item */}
      <Modal
        isOpen={itemModalOpen}
        onClose={closeItemModal}
        title={editingItem ? `Edit SKU — ${editingItem.itemCode}` : "Add Inventory Item"}
        size="md"
      >
        <form onSubmit={submitItem} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Item Code"
              required
              placeholder="STAT-A4-01"
              value={itemForm.itemCode}
              onChange={(e) => setItemForm((f) => ({ ...f, itemCode: e.target.value }))}
            />
            <Input
              label="Unit"
              required
              placeholder="piece, box, ream..."
              value={itemForm.unit}
              onChange={(e) => setItemForm((f) => ({ ...f, unit: e.target.value }))}
            />
          </div>
          <Input
            label="Item Name"
            required
            placeholder="A4 Copier Paper (500 Sheets)"
            value={itemForm.name}
            onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Category"
              placeholder="Stationery, Lab, Sports..."
              value={itemForm.category}
              onChange={(e) => setItemForm((f) => ({ ...f, category: e.target.value }))}
            />
            <Input
              label="Reorder Level"
              type="number"
              min="0"
              value={itemForm.reorderLevel}
              onChange={(e) => setItemForm((f) => ({ ...f, reorderLevel: e.target.value }))}
            />
          </div>
          {editingItem && (
            <Select
              label="Status"
              value={itemForm.status}
              onChange={(e) => setItemForm((f) => ({ ...f, status: e.target.value as ItemFormState["status"] }))}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="retired">Retired</option>
            </Select>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={closeItemModal}>
              Cancel
            </Button>
            <Button type="submit" loading={createItemMutation.isPending || updateItemMutation.isPending}>
              {editingItem ? "Update SKU" : "Create Item"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Record Stock Movement */}
      <Modal
        isOpen={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title="Record Stock Movement"
        size="md"
      >
        <form onSubmit={submitMovement} className="space-y-4">
          <Select
            label="Inventory Item"
            required
            value={movementItemId}
            onChange={(e) => setMovementItemId(e.target.value)}
          >
            <option value="">Select active item...</option>
            {items
              .filter((i) => i.status === "active")
              .map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name} ({i.itemCode}) — {i.quantity} {i.unit}
                </option>
              ))}
          </Select>

          <Select
            label="Movement Type"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as "stock_in" | "stock_out" | "adjustment")}
          >
            <option value="stock_in">Stock In (Add to stock)</option>
            <option value="stock_out">Stock Out (Issue / consume)</option>
            <option value="adjustment">Adjustment (+/- signed audit correction)</option>
          </Select>

          <Input
            label={movementType === "adjustment" ? "Signed Quantity (+/- non-zero)" : "Quantity"}
            type="number"
            required
            min={movementType === "adjustment" ? undefined : "1"}
            value={movementQty}
            onChange={(e) => setMovementQty(e.target.value)}
          />
          <Input
            label="Reason / Reference"
            placeholder="Monthly procurement, Lab issue, Audit count..."
            value={movementReason}
            onChange={(e) => setMovementReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setMovementModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={movementMutation.isPending}>
              Post Movement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Deactivate Item */}
      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Deactivate Inventory SKU"
        size="sm"
      >
        {deleteTarget && (
          <div className="space-y-4">
            {deleteTarget.quantity > 0 && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/12 p-3 text-xs text-amber-800">
                This SKU still has <strong>{deleteTarget.quantity} {deleteTarget.unit}</strong> on hand. Stock out or
                adjust to 0 before deactivating.
              </div>
            )}
            <p className="text-sm text-slate-600">
              Deactivate <strong>{deleteTarget.name}</strong> ({deleteTarget.itemCode})?
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteItemMutation.isPending}
                onClick={() => deleteItemMutation.mutate(deleteTarget._id)}
              >
                Deactivate
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
