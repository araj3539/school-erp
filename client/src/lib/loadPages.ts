import api from "./api";

export async function loadPages(
  path: string,
  filters = new URLSearchParams(),
  signal?: AbortSignal,
) {
  const rows = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams(filters);
    if (!params.has("limit")) params.set("limit", "100");
    params.set("page", String(page));
    const { data } = await api.get(path, { params, signal });
    rows.push(...data.data);
    if (page >= data.pagination.totalPages) return { data: rows };
  }
}
