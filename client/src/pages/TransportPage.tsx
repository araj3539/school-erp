import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  BarChart3,
  Bus,
  Download,
  Edit3,
  Gauge,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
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
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { Pagination } from "../components/ui/Pagination";
import { Table } from "../components/ui/Table";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  summarizeTransport,
  transportFleetToCsv,
  type TransportAllocationLike,
  type TransportRouteLike,
  type TransportVehicleLike,
} from "../components/operations/operationsHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, localCalendarDate } from "../utils";

type TransportTab = "routes" | "vehicles" | "allocations" | "analytics";

export default function TransportPage() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("transport:write");
  const canDelete = hasPermission("transport:delete");
  const canAllocate = hasPermission("transport:allocate");

  const [activeTab, setActiveTab] = useState<TransportTab>("routes");
  const [routePage, setRoutePage] = useState(1);
  const [search, setSearch] = useState("");

  // Route Modal
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<TransportRouteLike | null>(null);
  const [routeName, setRouteName] = useState("");
  const [routeCode, setRouteCode] = useState("");
  const [routeStatus, setRouteStatus] = useState<"active" | "inactive">("active");

  // Stops Drawer/Modal for a Route
  const [stopsRoute, setStopsRoute] = useState<TransportRouteLike | null>(null);
  const [stopName, setStopName] = useState("");
  const [stopSequence, setStopSequence] = useState("1");

  // Vehicle Modal
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<TransportVehicleLike | null>(null);
  const [regNo, setRegNo] = useState("");
  const [vehicleType, setVehicleType] = useState("School Bus");
  const [capacity, setCapacity] = useState("40");
  const [vehicleStatus, setVehicleStatus] = useState<"active" | "inactive">("active");

  // Allocation Modal
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocStudentId, setAllocStudentId] = useState("");
  const [allocRouteId, setAllocRouteId] = useState("");
  const [allocVehicleId, setAllocVehicleId] = useState("");
  const [allocStopId, setAllocStopId] = useState("");

  const routesQuery = useQuery({
    queryKey: ["transport-routes", routePage, search.trim()],
    queryFn: async ({ signal }) =>
      (
        await api.get("/transport/routes", {
          signal,
          params: { page: routePage, limit: 25, search: search.trim() || undefined },
        })
      ).data,
  });

  const vehiclesQuery = useQuery({
    queryKey: ["transport-vehicles"],
    queryFn: async ({ signal }) =>
      (await api.get("/transport/vehicles", { signal, params: { page: 1, limit: 100 } })).data,
  });

  const stopsQuery = useQuery({
    queryKey: ["transport-stops", stopsRoute?._id || allocRouteId || "all"],
    queryFn: async ({ signal }) =>
      (
        await api.get("/transport/stops", {
          signal,
          params: {
            page: 1,
            limit: 100,
            routeId: stopsRoute?._id || allocRouteId || undefined,
          },
        })
      ).data,
  });

  const allocationsQuery = useQuery({
    queryKey: ["transport-allocations"],
    queryFn: async ({ signal }) =>
      (await api.get("/transport/allocations", { signal, params: { page: 1, limit: 100, status: "active" } })).data,
  });

  const studentsQuery = useQuery({
    queryKey: ["transport-students"],
    enabled: allocModalOpen,
    queryFn: async () => (await api.get("/students", { params: { page: 1, limit: 100, status: "active" } })).data,
  });

  const routes = useMemo(() => (routesQuery.data?.data ?? []) as TransportRouteLike[], [routesQuery.data?.data]);
  const vehicles = useMemo(() => (vehiclesQuery.data?.data ?? []) as TransportVehicleLike[], [vehiclesQuery.data?.data]);
  const stops = useMemo(() => (stopsQuery.data?.data ?? []) as any[], [stopsQuery.data?.data]);
  const allocations = useMemo(
    () => (allocationsQuery.data?.data ?? []) as Array<TransportAllocationLike & { studentId?: any; stopId?: any }>,
    [allocationsQuery.data?.data],
  );
  const summary = useMemo(() => summarizeTransport(routes, vehicles, allocations), [routes, vehicles, allocations]);

  const invalidateTransport = () => {
    void qc.invalidateQueries({ queryKey: ["transport-routes"] });
    void qc.invalidateQueries({ queryKey: ["transport-vehicles"] });
    void qc.invalidateQueries({ queryKey: ["transport-stops"] });
    void qc.invalidateQueries({ queryKey: ["transport-allocations"] });
  };

  const saveRouteMutation = useMutation({
    mutationFn: async () => {
      const payload = { name: routeName.trim(), code: routeCode.trim(), status: routeStatus };
      return editingRoute
        ? (await api.put(`/transport/routes/${editingRoute._id}`, payload)).data
        : (await api.post("/transport/routes", payload)).data;
    },
    onSuccess: () => {
      invalidateTransport();
      setRouteModalOpen(false);
      setEditingRoute(null);
      addToast(editingRoute ? "Route updated." : "Transport route created.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save route."), "error"),
  });

  const deleteRouteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/transport/routes/${id}`),
    onSuccess: () => {
      invalidateTransport();
      addToast("Transport route deactivated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Cannot deactivate a route with active allocations."), "error"),
  });

  const createStopMutation = useMutation({
    mutationFn: async () => {
      if (!stopsRoute) return;
      return (
        await api.post(`/transport/routes/${stopsRoute._id}/stops`, {
          name: stopName.trim(),
          sequence: Math.max(1, Number(stopSequence || 1)),
          status: "active",
        })
      ).data;
    },
    onSuccess: () => {
      invalidateTransport();
      setStopName("");
      setStopSequence(String(stops.length + 2));
      addToast("Route stop added.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to add route stop."), "error"),
  });

  const saveVehicleMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        registrationNo: regNo.trim().toUpperCase(),
        vehicleType: vehicleType.trim(),
        capacity: Math.max(1, Number(capacity || 1)),
        status: vehicleStatus,
      };
      return editingVehicle
        ? (await api.put(`/transport/vehicles/${editingVehicle._id}`, payload)).data
        : (await api.post("/transport/vehicles", payload)).data;
    },
    onSuccess: () => {
      invalidateTransport();
      setVehicleModalOpen(false);
      setEditingVehicle(null);
      addToast(editingVehicle ? "Vehicle updated." : "Vehicle registered to fleet.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save vehicle."), "error"),
  });

  const deleteVehicleMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/transport/vehicles/${id}`),
    onSuccess: () => {
      invalidateTransport();
      addToast("Vehicle deactivated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Cannot deactivate a vehicle with allocated seats."), "error"),
  });

  const createAllocMutation = useMutation({
    mutationFn: () =>
      api.post("/transport/allocations", {
        studentId: allocStudentId,
        routeId: allocRouteId,
        vehicleId: allocVehicleId,
        stopId: allocStopId,
      }),
    onSuccess: () => {
      invalidateTransport();
      setAllocModalOpen(false);
      setAllocStudentId("");
      setAllocStopId("");
      addToast("Student assigned to route & vehicle.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to allocate student seat."), "error"),
  });

  const deleteAllocMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/transport/allocations/${id}`),
    onSuccess: () => {
      invalidateTransport();
      addToast("Student transport allocation released.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to release allocation."), "error"),
  });

  const openCreateRoute = () => {
    setEditingRoute(null);
    setRouteName("");
    setRouteCode("");
    setRouteStatus("active");
    setRouteModalOpen(true);
  };

  const openEditRoute = (r: TransportRouteLike) => {
    setEditingRoute(r);
    setRouteName(r.name);
    setRouteCode(r.code);
    setRouteStatus((r.status as "active" | "inactive") || "active");
    setRouteModalOpen(true);
  };

  const openCreateVehicle = () => {
    setEditingVehicle(null);
    setRegNo("");
    setVehicleType("School Bus");
    setCapacity("40");
    setVehicleStatus("active");
    setVehicleModalOpen(true);
  };

  const openEditVehicle = (v: TransportVehicleLike) => {
    setEditingVehicle(v);
    setRegNo(v.registrationNo);
    setVehicleType(v.vehicleType);
    setCapacity(String(v.capacity));
    setVehicleStatus((v.status as "active" | "inactive") || "active");
    setVehicleModalOpen(true);
  };

  const openAllocate = () => {
    const firstActiveRoute = routes.find((r) => r.status === "active")?._id || "";
    const firstAvailableVehicle =
      vehicles.find((v) => v.status === "active" && v.allocatedSeats < v.capacity)?._id || "";
    setAllocStudentId("");
    setAllocRouteId(firstActiveRoute);
    setAllocVehicleId(firstAvailableVehicle);
    setAllocStopId("");
    setAllocModalOpen(true);
  };

  const exportCsv = () => {
    if (!vehicles.length) return;
    const csv = transportFleetToCsv(vehicles);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transport-fleet-${localCalendarDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Fleet roster exported as CSV.", "success");
  };

  const routeColumns = [
    { key: "code", header: "Route Code", render: (r: TransportRouteLike) => <span className="font-mono font-bold text-slate-900">{r.code}</span> },
    { key: "name", header: "Route Name", render: (r: TransportRouteLike) => <span className="font-semibold text-slate-900">{r.name}</span> },
    {
      key: "status",
      header: "Status",
      render: (r: TransportRouteLike) => (
        <Badge variant={r.status === "active" ? "success" : "secondary"} className="capitalize">
          {r.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r: TransportRouteLike) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setStopsRoute(r);
              setStopName("");
              setStopSequence("1");
            }}
          >
            <MapPin className="mr-1 h-3.5 w-3.5 text-primary-600" />
            Stops
          </Button>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEditRoute(r)} title="Edit route">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && r.status === "active" && (
            <Button size="sm" variant="ghost" onClick={() => deleteRouteMutation.mutate(r._id)} title="Deactivate route">
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const vehicleColumns = [
    {
      key: "registrationNo",
      header: "Vehicle",
      render: (v: TransportVehicleLike) => (
        <div>
          <p className="font-mono font-bold text-slate-900">{v.registrationNo}</p>
          <p className="text-xs text-slate-500">{v.vehicleType}</p>
        </div>
      ),
    },
    {
      key: "capacity",
      header: "Seat Occupancy",
      render: (v: TransportVehicleLike) => {
        const pct = v.capacity > 0 ? Math.min(100, Math.round((v.allocatedSeats / v.capacity) * 100)) : 0;
        return (
          <div className="min-w-[160px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-slate-800">
                {v.allocatedSeats}/{v.capacity} seats
              </span>
              <span className="font-mono text-[11px] text-slate-500">{pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={cn(
                  "h-full rounded-full",
                  pct >= 95 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500",
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (v: TransportVehicleLike) => (
        <Badge variant={v.status === "active" ? "success" : "secondary"} className="capitalize">
          {v.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (v: TransportVehicleLike) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEditVehicle(v)} title="Edit vehicle">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && v.status === "active" && (
            <Button size="sm" variant="ghost" onClick={() => deleteVehicleMutation.mutate(v._id)} title="Deactivate vehicle">
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const allocationColumns = [
    {
      key: "studentId",
      header: "Student Rider",
      render: (a: any) => (
        <div>
          <p className="font-semibold text-slate-900">
            {a.studentId ? `${a.studentId.firstName} ${a.studentId.lastName}` : "—"}
          </p>
          <p className="font-mono text-[11px] text-slate-500">{a.studentId?.admissionNo || ""}</p>
        </div>
      ),
    },
    {
      key: "routeId",
      header: "Route & Stop",
      render: (a: any) => (
        <div>
          <p className="text-sm font-medium text-slate-800">{a.routeId?.name || "—"}</p>
          <p className="text-xs text-slate-500">
            Stop #{a.stopId?.sequence ?? "—"} · {a.stopId?.name || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "vehicleId",
      header: "Vehicle",
      render: (a: any) => <Badge variant="info" className="font-mono">{a.vehicleId?.registrationNo || "—"}</Badge>,
    },
    {
      key: "actions",
      header: "",
      render: (a: any) =>
        canAllocate ? (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              loading={deleteAllocMutation.isPending}
              onClick={() => deleteAllocMutation.mutate(a._id)}
            >
              Release Seat
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Transport Hero */}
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
              Operations · Mobility Fleet OS
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />
              <span>
                Transport &amp;{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  Fleet Command
                </span>
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Orchestrate bus routes, sequenced pickup stops, live vehicle seat capacities, and student rider
              allocations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!vehicles.length}
              onClick={exportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-cyan-300" />
              Export Fleet CSV
            </button>
            {canAllocate && (
              <button
                type="button"
                onClick={openAllocate}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-500/15 px-4 text-xs font-bold text-cyan-100 backdrop-blur-md transition hover:bg-cyan-500/25"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Assign Rider
              </button>
            )}
            {canWrite && (
              <Button size="sm" onClick={activeTab === "vehicles" ? openCreateVehicle : openCreateRoute}>
                <Plus className="mr-1.5 h-4 w-4" />
                {activeTab === "vehicles" ? "Add Vehicle" : "Add Route"}
              </Button>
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
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Active Routes</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.activeRoutes} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{routes.length} configured corridors</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <Route className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Fleet Vehicles</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.activeVehiclesCount} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{summary.totalCapacity} combined seats</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <Bus className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Seat Occupancy</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.seatUtilizationPct} formatter={(v) => `${Math.round(v)}%`} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{summary.availableSeats} open seats left</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <Gauge className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Assigned Riders</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.activeAllocations} />
                </p>
                <p className="mt-1 text-xs text-slate-500">Active student allocations</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600">
                <Users className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Tabs */}
      <SegmentedTabs
        items={[
          { value: "routes", label: `Routes (${routes.length})` },
          { value: "vehicles", label: `Vehicles (${vehicles.length})` },
          { value: "allocations", label: `Riders (${allocations.length})` },
          { value: "analytics", label: "Fleet Analytics" },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v as TransportTab)}
        className="w-full sm:w-auto"
      />

      {activeTab === "routes" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              aria-label="Search school routes"
              placeholder="Search route name or code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setRoutePage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              className="sm:w-72"
            />
            <Button variant="outline" size="sm" onClick={() => routesQuery.refetch()} disabled={routesQuery.isFetching}>
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", routesQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            <Table
              data={routes}
              columns={routeColumns}
              keyExtractor={(r) => r._id}
              onRowClick={canWrite ? openEditRoute : undefined}
              isLoading={routesQuery.isLoading}
              emptyMessage="No transport routes created yet."
            />
            {routesQuery.data?.pagination && routesQuery.data.pagination.totalPages > 1 && (
              <div className="mt-4">
                <Pagination
                  page={routePage}
                  totalPages={routesQuery.data.pagination.totalPages}
                  total={routesQuery.data.pagination.total}
                  onPageChange={setRoutePage}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "vehicles" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">School Fleet Vehicles</h2>
              <p className="text-xs text-slate-500">Live seat capacity enforcement prevents over-allocation</p>
            </div>
            {canWrite && (
              <Button size="sm" onClick={openCreateVehicle}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Vehicle
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <Table
              data={vehicles}
              columns={vehicleColumns}
              keyExtractor={(v) => v._id}
              onRowClick={canWrite ? openEditVehicle : undefined}
              isLoading={vehiclesQuery.isLoading}
              emptyMessage="No fleet vehicles registered yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "allocations" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">Active Rider Allocations</h2>
              <p className="text-xs text-slate-500">Students currently assigned to school buses and pickup stops</p>
            </div>
            {canAllocate && (
              <Button size="sm" onClick={openAllocate}>
                <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                Assign Rider
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <Table
              data={allocations}
              columns={allocationColumns}
              keyExtractor={(a) => a._id}
              isLoading={allocationsQuery.isLoading}
              emptyMessage="No active student allocations yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "analytics" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              <h2 className="font-display text-base font-bold text-slate-950">Vehicle Seat Capacity vs. Allocated Seats</h2>
            </div>
          </CardHeader>
          <CardContent>
            {summary.fleetChart.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">Add active fleet vehicles to inspect seat utilization.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.fleetChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="allocated" name="Allocated Seats" stackId="a" fill="#22d3ee" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="available" name="Available Seats" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Create / Edit Route */}
      <Modal
        isOpen={routeModalOpen}
        onClose={() => setRouteModalOpen(false)}
        title={editingRoute ? `Edit Route — ${editingRoute.code}` : "Create Transport Route"}
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveRouteMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input label="Route Code" required placeholder="RT-NORTH-01" value={routeCode} onChange={(e) => setRouteCode(e.target.value)} />
          <Input label="Route Name" required placeholder="Boring Road → Campus" value={routeName} onChange={(e) => setRouteName(e.target.value)} />
          <Select label="Status" value={routeStatus} onChange={(e) => setRouteStatus(e.target.value as "active" | "inactive")}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setRouteModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveRouteMutation.isPending}>
              {editingRoute ? "Update Route" : "Create Route"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Route Stop Sequencer */}
      <Modal
        isOpen={Boolean(stopsRoute)}
        onClose={() => setStopsRoute(null)}
        title={stopsRoute ? `Route Stops — ${stopsRoute.name} (${stopsRoute.code})` : "Route Stops"}
        size="md"
      >
        {stopsRoute && (
          <div className="space-y-5">
            {stops.length ? (
              <div className="space-y-2">
                {stops.map((stop: any) => (
                  <div
                    key={stop._id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-500/15 font-mono text-xs font-bold text-primary-700">
                        {stop.sequence}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{stop.name}</span>
                    </div>
                    <Badge variant={stop.status === "active" ? "success" : "secondary"}>{stop.status}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300/70 p-4 text-center text-xs text-slate-500">
                No pickup stops defined on this route yet.
              </p>
            )}

            {canWrite && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createStopMutation.mutate();
                }}
                className="space-y-3 border-t border-slate-200/70 pt-4"
              >
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Add Pickup Stop</p>
                <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
                  <Input
                    label="Stop Name"
                    required
                    placeholder="Main Chowk Gate"
                    value={stopName}
                    onChange={(e) => setStopName(e.target.value)}
                  />
                  <Input
                    label="Sequence #"
                    type="number"
                    min="1"
                    required
                    value={stopSequence}
                    onChange={(e) => setStopSequence(e.target.value)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button size="sm" type="submit" loading={createStopMutation.isPending}>
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add Stop
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Create / Edit Vehicle */}
      <Modal
        isOpen={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        title={editingVehicle ? `Edit Vehicle — ${editingVehicle.registrationNo}` : "Register Fleet Vehicle"}
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveVehicleMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input label="Registration No" required placeholder="BR01AB4567" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Vehicle Type" required placeholder="Bus, Mini-Bus, Van" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
            <Input label="Seat Capacity" type="number" min="1" max="500" required value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </div>
          <Select label="Status" value={vehicleStatus} onChange={(e) => setVehicleStatus(e.target.value as "active" | "inactive")}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setVehicleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveVehicleMutation.isPending}>
              {editingVehicle ? "Update Vehicle" : "Register Vehicle"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Assign Student Rider */}
      <Modal isOpen={allocModalOpen} onClose={() => setAllocModalOpen(false)} title="Assign Student to Transport" size="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!allocStudentId || !allocRouteId || !allocVehicleId || !allocStopId) {
              addToast("Choose student, route, stop, and vehicle.", "error");
              return;
            }
            createAllocMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select label="Student" required value={allocStudentId} onChange={(e) => setAllocStudentId(e.target.value)}>
            <option value="">Select active student...</option>
            {(studentsQuery.data?.data ?? []).map((s: any) => (
              <option key={s._id} value={s._id}>
                {s.firstName} {s.lastName} ({s.admissionNo})
              </option>
            ))}
          </Select>

          <Select
            label="Route"
            required
            value={allocRouteId}
            onChange={(e) => {
              setAllocRouteId(e.target.value);
              setAllocStopId("");
            }}
          >
            <option value="">Select active route...</option>
            {routes
              .filter((r) => r.status === "active")
              .map((r) => (
                <option key={r._id} value={r._id}>
                  {r.code} — {r.name}
                </option>
              ))}
          </Select>

          <Select label="Pickup Stop" required value={allocStopId} onChange={(e) => setAllocStopId(e.target.value)}>
            <option value="">Select route stop...</option>
            {stops
              .filter((s: any) => s.status === "active")
              .map((s: any) => (
                <option key={s._id} value={s._id}>
                  #{s.sequence} — {s.name}
                </option>
              ))}
          </Select>

          <Select label="Vehicle (with open seats)" required value={allocVehicleId} onChange={(e) => setAllocVehicleId(e.target.value)}>
            <option value="">Select vehicle...</option>
            {vehicles
              .filter((v) => v.status === "active" && v.allocatedSeats < v.capacity)
              .map((v) => (
                <option key={v._id} value={v._id}>
                  {v.registrationNo} ({v.capacity - v.allocatedSeats} seats free)
                </option>
              ))}
          </Select>

          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setAllocModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createAllocMutation.isPending}>
              Confirm Allocation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
