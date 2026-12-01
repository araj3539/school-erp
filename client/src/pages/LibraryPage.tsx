import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { Card, CardContent } from "../components/ui/Card";
import { Pagination } from "../components/ui/Pagination";
import { Table } from "../components/ui/Table";
import api from "../lib/api";

const columns = [
  { key: "title", header: "Title" },
  { key: "author", header: "Author" },
  { key: "category", header: "Category" },
  { key: "isbn", header: "ISBN" },
  { key: "status", header: "Status" }
];

export default function LibraryPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["library-books", page, search.trim()],
    queryFn: async ({ signal }) => (await api.get("/library/books", {
      signal, params: { page, limit: 25, search: search.trim() || undefined },
    })).data,
  });
  const pagination = query.data?.pagination;
  return <div className="space-y-5">
    <header className="flex items-center gap-4">
      <BookOpen size={32} className="shrink-0 text-emerald-800" aria-hidden="true" />
      <div><h1>Book catalog</h1><p className="mt-2 text-sm text-slate-600">Search the school catalog and check book status.</p></div>
    </header>
    <Card><CardContent>
      <label className="mb-4 block max-w-md text-sm font-semibold">Search book catalog
        <input className="input mt-2" type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      </label>
      {query.isError ? <div role="alert">Unable to load book catalog. <button className="underline" onClick={() => query.refetch()}>Retry</button></div> :
        <Table data={query.data?.data ?? []} columns={columns} keyExtractor={(row: { _id: string }) => row._id}
          isLoading={query.isLoading} emptyMessage="No matching records." />}
      {pagination && <Pagination page={page} totalPages={pagination.totalPages} total={pagination.total} onPageChange={setPage} />}
    </CardContent></Card>
  </div>;
}
