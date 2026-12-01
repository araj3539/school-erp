import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bus } from "lucide-react";
import { Card, CardContent } from "../components/ui/Card";
import { Pagination } from "../components/ui/Pagination";
import { Table } from "../components/ui/Table";
import api from "../lib/api";

const columns = [
  { key: "code", header: "Code" },
  { key: "name", header: "Name" },
  { key: "status", header: "Status" }
];

export default function TransportPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["transport-routes", page, search.trim()],
    queryFn: async ({ signal }) => (await api.get("/transport/routes", {
      signal, params: { page, limit: 25, search: search.trim() || undefined },
    })).data,
  });
  const pagination = query.data?.pagination;
  return <div className="space-y-5">
    <header className="flex items-center gap-4">
      <Bus size={32} className="shrink-0 text-emerald-800" aria-hidden="true" />
      <div><h1>School routes</h1><p className="mt-2 text-sm text-slate-600">Find a route by name or code and check its status.</p></div>
    </header>
    <Card><CardContent>
      <label className="mb-4 block max-w-md text-sm font-semibold">Search school routes
        <input className="input mt-2" type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      </label>
      {query.isError ? <div role="alert">Unable to load school routes. <button className="underline" onClick={() => query.refetch()}>Retry</button></div> :
        <Table data={query.data?.data ?? []} columns={columns} keyExtractor={(row: { _id: string }) => row._id}
          isLoading={query.isLoading} emptyMessage="No matching records." />}
      {pagination && <Pagination page={page} totalPages={pagination.totalPages} total={pagination.total} onPageChange={setPage} />}
    </CardContent></Card>
  </div>;
}
