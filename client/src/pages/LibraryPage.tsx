import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  AlertTriangle,
  BarChart3,
  BookCopy,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  libraryBooksToCsv,
  summarizeLibrary,
  type LibraryBookLike,
  type LibraryCopyLike,
  type LibraryLoanLike,
} from "../components/operations/operationsHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDate, localCalendarDate } from "../utils";

type LibraryTab = "books" | "copies" | "loans" | "analytics";

type BookFormState = {
  title: string;
  author: string;
  isbn: string;
  category: string;
  publisher: string;
  shelfLocation: string;
  publicationYear: string;
  status: "active" | "inactive";
};

const emptyBookForm = (): BookFormState => ({
  title: "",
  author: "",
  isbn: "",
  category: "",
  publisher: "",
  shelfLocation: "",
  publicationYear: "",
  status: "active",
});

function defaultDueDate(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 14);
  return dt.toISOString().slice(0, 10);
}

const COPY_STATUS_BADGE: Record<string, "success" | "info" | "warning" | "danger" | "secondary"> = {
  available: "success",
  issued: "info",
  damaged: "warning",
  lost: "danger",
  retired: "secondary",
};

const LOAN_STATUS_BADGE: Record<string, "info" | "success" | "danger"> = {
  active: "info",
  returned: "success",
  overdue: "danger",
};

export default function LibraryPage() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("library:write");
  const canDelete = hasPermission("library:delete");
  const canCirculate = hasPermission("library:circulate");

  const [activeTab, setActiveTab] = useState<LibraryTab>("books");
  const [bookPage, setBookPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loanFilter, setLoanFilter] = useState<"" | "active" | "overdue" | "returned">("");

  // Book Modal
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<any | null>(null);
  const [bookForm, setBookForm] = useState<BookFormState>(emptyBookForm());
  const [deactivateBookTarget, setDeactivateBookTarget] = useState<any | null>(null);

  // Copy Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyBookId, setCopyBookId] = useState("");
  const [accessionNo, setAccessionNo] = useState("");
  const [copyCondition, setCopyCondition] = useState("");
  const [editingCopy, setEditingCopy] = useState<any | null>(null);
  const [editCopyStatus, setEditCopyStatus] = useState<"available" | "damaged" | "lost" | "retired">("available");

  // Issue Loan Modal
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueCopyId, setIssueCopyId] = useState("");
  const [borrowerType, setBorrowerType] = useState<"student" | "staff">("student");
  const [borrowerId, setBorrowerId] = useState("");
  const [dueDate, setDueDate] = useState(defaultDueDate());
  const [dailyFineRate, setDailyFineRate] = useState("5");
  const [loanNotes, setLoanNotes] = useState("");

  const booksQuery = useQuery({
    queryKey: ["library-books", bookPage, search.trim()],
    queryFn: async ({ signal }) =>
      (
        await api.get("/library/books", {
          signal,
          params: { page: bookPage, limit: 25, search: search.trim() || undefined },
        })
      ).data,
  });

  const copiesQuery = useQuery({
    queryKey: ["library-copies"],
    queryFn: async ({ signal }) => (await api.get("/library/copies", { signal, params: { page: 1, limit: 100 } })).data,
  });

  const loansQuery = useQuery({
    queryKey: ["library-loans", loanFilter],
    queryFn: async ({ signal }) =>
      (
        await api.get("/library/loans", {
          signal,
          params: { page: 1, limit: 100, status: loanFilter || undefined },
        })
      ).data,
  });

  const studentsQuery = useQuery({
    queryKey: ["library-borrower-students"],
    enabled: issueModalOpen && borrowerType === "student",
    queryFn: async () => (await api.get("/students", { params: { page: 1, limit: 100, status: "active" } })).data,
  });

  const staffQuery = useQuery({
    queryKey: ["library-borrower-staff"],
    enabled: issueModalOpen && borrowerType === "staff",
    queryFn: async () => (await api.get("/staff", { params: { page: 1, limit: 100, status: "active" } })).data,
  });

  const books = useMemo(() => (booksQuery.data?.data ?? []) as LibraryBookLike[], [booksQuery.data?.data]);
  const copies = useMemo(() => (copiesQuery.data?.data ?? []) as LibraryCopyLike[], [copiesQuery.data?.data]);
  const loans = useMemo(() => (loansQuery.data?.data ?? []) as LibraryLoanLike[], [loansQuery.data?.data]);
  const summary = useMemo(() => summarizeLibrary(books, copies, loans), [books, copies, loans]);

  const availableCopies = useMemo(() => copies.filter((c) => c.status === "available"), [copies]);

  const invalidateLibrary = () => {
    void qc.invalidateQueries({ queryKey: ["library-books"] });
    void qc.invalidateQueries({ queryKey: ["library-copies"] });
    void qc.invalidateQueries({ queryKey: ["library-loans"] });
  };

  const createBookMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/library/books", payload),
    onSuccess: () => {
      invalidateLibrary();
      closeBookModal();
      addToast("Book added to library catalog.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to create book."), "error"),
  });

  const updateBookMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.put(`/library/books/${id}`, payload),
    onSuccess: () => {
      invalidateLibrary();
      closeBookModal();
      addToast("Book details updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update book."), "error"),
  });

  const deactivateBookMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/library/books/${id}`),
    onSuccess: () => {
      invalidateLibrary();
      setDeactivateBookTarget(null);
      addToast("Book deactivated from active catalog.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Cannot deactivate a book with issued copies."), "error"),
  });

  const createCopyMutation = useMutation({
    mutationFn: ({ bookId, payload }: { bookId: string; payload: Record<string, unknown> }) =>
      api.post(`/library/books/${bookId}/copies`, payload),
    onSuccess: () => {
      invalidateLibrary();
      setCopyModalOpen(false);
      setAccessionNo("");
      setCopyCondition("");
      addToast("Physical accession copy registered.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to register copy."), "error"),
  });

  const updateCopyMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.put(`/library/copies/${id}`, payload),
    onSuccess: () => {
      invalidateLibrary();
      setEditingCopy(null);
      addToast("Copy status updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update copy."), "error"),
  });

  const issueLoanMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post("/library/loans", payload),
    onSuccess: () => {
      invalidateLibrary();
      setIssueModalOpen(false);
      setBorrowerId("");
      setLoanNotes("");
      addToast("Book copy issued to borrower.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to issue loan."), "error"),
  });

  const returnLoanMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/library/loans/${id}/return`, {})).data,
    onSuccess: (res) => {
      invalidateLibrary();
      const fine = Number(res?.fineAmount || 0);
      addToast(fine > 0 ? `Book returned · Fine due: ${formatCurrency(fine)}` : "Book returned on time.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to return loan."), "error"),
  });

  const loseLoanMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/library/loans/${id}/lose`, {})).data,
    onSuccess: () => {
      invalidateLibrary();
      addToast("Loan closed and copy marked as lost.", "info");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to mark loan lost."), "error"),
  });

  function closeBookModal() {
    setBookModalOpen(false);
    setEditingBook(null);
    setBookForm(emptyBookForm());
  }

  const openCreateBook = () => {
    setEditingBook(null);
    setBookForm(emptyBookForm());
    setBookModalOpen(true);
  };

  const openEditBook = (book: any) => {
    setEditingBook(book);
    setBookForm({
      title: book.title || "",
      author: book.author || "",
      isbn: book.isbn || "",
      category: book.category || "",
      publisher: book.publisher || "",
      shelfLocation: book.shelfLocation || "",
      publicationYear: book.publicationYear ? String(book.publicationYear) : "",
      status: book.status || "active",
    });
    setBookModalOpen(true);
  };

  const openAddCopy = (bookId?: string) => {
    setCopyBookId(bookId || books.find((b) => b.status === "active")?._id || "");
    setAccessionNo("");
    setCopyCondition("");
    setCopyModalOpen(true);
  };

  const openIssueLoan = (preselectedCopyId?: string) => {
    setIssueCopyId(preselectedCopyId || availableCopies[0]?._id || "");
    setBorrowerType("student");
    setBorrowerId("");
    setDueDate(defaultDueDate());
    setDailyFineRate("5");
    setLoanNotes("");
    setIssueModalOpen(true);
  };

  const submitBook = (event: React.FormEvent) => {
    event.preventDefault();
    const payload: Record<string, unknown> = {
      title: bookForm.title.trim(),
      author: bookForm.author.trim(),
      ...(bookForm.isbn.trim() ? { isbn: bookForm.isbn.trim() } : {}),
      ...(bookForm.category.trim() ? { category: bookForm.category.trim() } : {}),
      ...(bookForm.publisher.trim() ? { publisher: bookForm.publisher.trim() } : {}),
      ...(bookForm.shelfLocation.trim() ? { shelfLocation: bookForm.shelfLocation.trim() } : {}),
      ...(bookForm.publicationYear ? { publicationYear: Number(bookForm.publicationYear) } : {}),
      status: bookForm.status,
    };
    if (editingBook) updateBookMutation.mutate({ id: editingBook._id, payload });
    else createBookMutation.mutate(payload);
  };

  const submitCopy = (event: React.FormEvent) => {
    event.preventDefault();
    if (!copyBookId) {
      addToast("Select an active book first.", "error");
      return;
    }
    createCopyMutation.mutate({
      bookId: copyBookId,
      payload: {
        accessionNo: accessionNo.trim(),
        status: "available",
        ...(copyCondition.trim() ? { conditionNote: copyCondition.trim() } : {}),
      },
    });
  };

  const submitIssueLoan = (event: React.FormEvent) => {
    event.preventDefault();
    if (!issueCopyId || !borrowerId) {
      addToast("Select an available copy and borrower.", "error");
      return;
    }
    issueLoanMutation.mutate({
      copyId: issueCopyId,
      borrowerType,
      borrowerId,
      dueAt: new Date(`${dueDate}T23:59:59.000Z`).toISOString(),
      dailyFineRate: Math.max(0, Number(dailyFineRate || 0)),
      ...(loanNotes.trim() ? { notes: loanNotes.trim() } : {}),
    });
  };

  const exportCsv = () => {
    if (!books.length) return;
    const csv = libraryBooksToCsv(books);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `library-catalog-${localCalendarDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Library catalog exported as CSV.", "success");
  };

  const bookColumns = [
    {
      key: "title",
      header: "Book Title",
      render: (row: any) => (
        <div className="min-w-[200px]">
          <p className="font-semibold text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">{row.author}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (row: any) => (row.category ? <Badge variant="secondary">{row.category}</Badge> : "—"),
    },
    {
      key: "isbn",
      header: "ISBN / Shelf",
      render: (row: any) => (
        <div>
          <p className="font-mono text-xs text-slate-700">{row.isbn || "—"}</p>
          {row.shelfLocation && <p className="text-[11px] text-slate-400">Shelf {row.shelfLocation}</p>}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row: any) => (
        <Badge variant={row.status === "active" ? "success" : "secondary"} className="capitalize">
          {row.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (row: any) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && row.status === "active" && (
            <Button size="sm" variant="outline" onClick={() => openAddCopy(row._id)}>
              <Plus className="mr-1 h-3 w-3" />
              Copy
            </Button>
          )}
          {canWrite && (
            <Button size="sm" variant="ghost" onClick={() => openEditBook(row)} title="Edit book">
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && row.status === "active" && (
            <Button size="sm" variant="ghost" onClick={() => setDeactivateBookTarget(row)} title="Deactivate book">
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const copyColumns = [
    { key: "accessionNo", header: "Accession No", render: (c: any) => <span className="font-mono font-bold text-slate-900">{c.accessionNo}</span> },
    {
      key: "bookId",
      header: "Book",
      render: (c: any) => (
        <div>
          <p className="font-semibold text-slate-900">{c.bookId?.title || "—"}</p>
          <p className="text-xs text-slate-500">{c.bookId?.author || ""}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "State",
      render: (c: any) => (
        <Badge variant={COPY_STATUS_BADGE[c.status] || "secondary"} className="capitalize">
          {c.status}
        </Badge>
      ),
    },
    { key: "conditionNote", header: "Condition", render: (c: any) => c.conditionNote || "—" },
    {
      key: "actions",
      header: "",
      render: (c: any) => (
        <div className="flex justify-end gap-1">
          {canCirculate && c.status === "available" && (
            <Button size="sm" variant="outline" onClick={() => openIssueLoan(c._id)}>
              Issue
            </Button>
          )}
          {canWrite && c.status !== "issued" && c.status !== "retired" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditingCopy(c);
                setEditCopyStatus(c.status === "available" ? "damaged" : "available");
              }}
              title="Update copy state"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const loanColumns = [
    {
      key: "copyId",
      header: "Accession Copy",
      render: (l: any) => <span className="font-mono font-bold text-slate-900">{l.copyId?.accessionNo || "—"}</span>,
    },
    {
      key: "borrowerType",
      header: "Borrower",
      render: (l: any) => (
        <Badge variant="secondary" className="capitalize">
          {l.borrowerType}
        </Badge>
      ),
    },
    {
      key: "dueAt",
      header: "Due Date",
      render: (l: any) => <span className="font-mono text-xs">{formatDate(l.dueAt)}</span>,
    },
    {
      key: "fineAmount",
      header: "Fine",
      render: (l: any) => (
        <span className="font-mono text-xs font-bold text-slate-800">
          {l.fineAmount ? formatCurrency(l.fineAmount) : l.dailyFineRate ? `${formatCurrency(l.dailyFineRate)}/d` : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (l: any) => (
        <Badge variant={LOAN_STATUS_BADGE[l.status] || "info"} className="capitalize">
          {l.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (l: any) =>
        canCirculate && l.status !== "returned" ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              loading={returnLoanMutation.isPending}
              onClick={() => returnLoanMutation.mutate(l._id)}
            >
              <RotateCcw className="mr-1 h-3 w-3 text-emerald-600" />
              Return
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={loseLoanMutation.isPending}
              onClick={() => loseLoanMutation.mutate(l._id)}
              title="Mark copy lost"
            >
              <XCircle className="h-3.5 w-3.5 text-rose-600" />
            </Button>
          </div>
        ) : null,
    },
  ];

  const borrowerOptions =
    borrowerType === "student"
      ? (studentsQuery.data?.data ?? []).map((s: any) => ({
          id: s._id,
          label: `${s.firstName} ${s.lastName} (${s.admissionNo})`,
        }))
      : (staffQuery.data?.data ?? []).map((s: any) => ({
          id: s._id,
          label: `${s.firstName} ${s.lastName} (${s.employeeId || s.department})`,
        }));

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Library Hero */}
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
              Operations · Library OS
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-cyan-300" aria-hidden="true" />
              <span>
                Library &amp;{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  Circulation
                </span>
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Catalog titles, track physical accession copies, circulate loans to students &amp; staff, and auto-calculate
              overdue fines.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!books.length}
              onClick={exportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-cyan-300" />
              Export CSV
            </button>
            {canCirculate && (
              <button
                type="button"
                disabled={availableCopies.length === 0}
                onClick={() => openIssueLoan()}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-500/15 px-4 text-xs font-bold text-cyan-100 backdrop-blur-md transition hover:bg-cyan-500/25 disabled:opacity-50"
              >
                <BookMarked className="h-3.5 w-3.5" />
                Issue Loan
              </button>
            )}
            {canWrite && (
              <Button size="sm" onClick={openCreateBook}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add Book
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
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Catalog Titles</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={booksQuery.data?.pagination?.total ?? books.length} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{summary.activeBooks} active on page</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <BookOpen className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Physical Copies</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.totalCopies} />
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {summary.copyCounts.available} available · {summary.utilizationRate}% checked out
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <BookCopy className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Active Loans</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.activeLoans + summary.overdueLoans} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{summary.activeLoans} on schedule</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Overdue Loans</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={summary.overdueLoans} />
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Fines logged: {formatCurrency(summary.totalFinesCollected)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Navigation Tabs */}
      <SegmentedTabs
        items={[
          { value: "books", label: `Catalog (${books.length})` },
          { value: "copies", label: `Copies (${copies.length})` },
          { value: "loans", label: `Loans (${loans.length})` },
          { value: "analytics", label: "Analytics" },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v as LibraryTab)}
        className="w-full sm:w-auto"
      />

      {activeTab === "books" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              aria-label="Search book catalog"
              placeholder="Search title, author, ISBN..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setBookPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
              className="sm:w-72"
            />
            <Button variant="outline" size="sm" onClick={() => booksQuery.refetch()} disabled={booksQuery.isFetching}>
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", booksQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            <Table
              data={books}
              columns={bookColumns}
              keyExtractor={(b) => b._id}
              onRowClick={canWrite ? openEditBook : undefined}
              isLoading={booksQuery.isLoading}
              emptyMessage="No books found in catalog."
            />
            {booksQuery.data?.pagination && booksQuery.data.pagination.totalPages > 1 && (
              <div className="mt-4">
                <Pagination
                  page={bookPage}
                  totalPages={booksQuery.data.pagination.totalPages}
                  total={booksQuery.data.pagination.total}
                  onPageChange={setBookPage}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "copies" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950">Physical Accession Copies</h2>
              <p className="text-xs text-slate-500">Every tracked shelf copy with live circulation state</p>
            </div>
            {canWrite && (
              <Button size="sm" variant="outline" onClick={() => openAddCopy()}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Register Copy
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <Table
              data={copies}
              columns={copyColumns}
              keyExtractor={(c) => c._id}
              isLoading={copiesQuery.isLoading}
              emptyMessage="No physical copies registered yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "loans" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { value: "", label: "All Loans" },
                  { value: "active", label: "Active" },
                  { value: "overdue", label: "Overdue" },
                  { value: "returned", label: "Returned" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.value || "all"}
                  type="button"
                  onClick={() => setLoanFilter(chip.value)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                    loanFilter === chip.value
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            {canCirculate && (
              <Button size="sm" disabled={availableCopies.length === 0} onClick={() => openIssueLoan()}>
                <BookMarked className="mr-1.5 h-3.5 w-3.5" />
                Issue Loan
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <Table
              data={loans}
              columns={loanColumns}
              keyExtractor={(l) => l._id}
              isLoading={loansQuery.isLoading}
              emptyMessage="No library loans match this filter."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === "analytics" && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              <h2 className="font-display text-base font-bold text-slate-950">Catalog Distribution by Category</h2>
            </div>
          </CardHeader>
          <CardContent>
            {summary.categoryChart.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">Add catalog titles to view category analytics.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.categoryChart} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="libCatGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#818cf8" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.8} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => [`${v} titles`, "Books"]} />
                    <Bar dataKey="count" fill="url(#libCatGrad)" radius={[8, 8, 2, 2]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Create / Edit Book */}
      <Modal isOpen={bookModalOpen} onClose={closeBookModal} title={editingBook ? "Edit Book" : "Add Book to Catalog"} size="lg">
        <form onSubmit={submitBook} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Title"
              required
              value={bookForm.title}
              onChange={(e) => setBookForm((f) => ({ ...f, title: e.target.value }))}
              className="sm:col-span-2"
            />
            <Input
              label="Author"
              required
              value={bookForm.author}
              onChange={(e) => setBookForm((f) => ({ ...f, author: e.target.value }))}
            />
            <Input
              label="ISBN"
              value={bookForm.isbn}
              onChange={(e) => setBookForm((f) => ({ ...f, isbn: e.target.value }))}
              placeholder="978-0134685991"
            />
            <Input
              label="Category"
              value={bookForm.category}
              onChange={(e) => setBookForm((f) => ({ ...f, category: e.target.value }))}
              placeholder="Science, Literature, Reference..."
            />
            <Input
              label="Shelf Location"
              value={bookForm.shelfLocation}
              onChange={(e) => setBookForm((f) => ({ ...f, shelfLocation: e.target.value }))}
              placeholder="Rack B-3"
            />
            <Input
              label="Publisher"
              value={bookForm.publisher}
              onChange={(e) => setBookForm((f) => ({ ...f, publisher: e.target.value }))}
            />
            <Input
              label="Publication Year"
              type="number"
              min="1000"
              max="2100"
              value={bookForm.publicationYear}
              onChange={(e) => setBookForm((f) => ({ ...f, publicationYear: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={closeBookModal}>
              Cancel
            </Button>
            <Button type="submit" loading={createBookMutation.isPending || updateBookMutation.isPending}>
              {editingBook ? "Update Book" : "Save Book"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Register Physical Copy */}
      <Modal isOpen={copyModalOpen} onClose={() => setCopyModalOpen(false)} title="Register Accession Copy" size="md">
        <form onSubmit={submitCopy} className="space-y-4">
          <Select label="Catalog Book" required value={copyBookId} onChange={(e) => setCopyBookId(e.target.value)}>
            <option value="">Select book...</option>
            {books
              .filter((b) => b.status === "active")
              .map((b) => (
                <option key={b._id} value={b._id}>
                  {b.title} — {b.author}
                </option>
              ))}
          </Select>
          <Input
            label="Accession Number"
            required
            placeholder="ACC-2026-0042"
            value={accessionNo}
            onChange={(e) => setAccessionNo(e.target.value)}
          />
          <Input
            label="Condition Note (optional)"
            placeholder="Hardcover, new condition"
            value={copyCondition}
            onChange={(e) => setCopyCondition(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setCopyModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createCopyMutation.isPending}>
              Add Copy
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Update Copy State */}
      <Modal isOpen={Boolean(editingCopy)} onClose={() => setEditingCopy(null)} title={`Update Copy ${editingCopy?.accessionNo || ""}`} size="sm">
        {editingCopy && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateCopyMutation.mutate({ id: editingCopy._id, payload: { status: editCopyStatus } });
            }}
            className="space-y-4"
          >
            <Select
              label="Copy Status"
              value={editCopyStatus}
              onChange={(e) => setEditCopyStatus(e.target.value as typeof editCopyStatus)}
            >
              <option value="available">Available</option>
              <option value="damaged">Damaged</option>
              <option value="lost">Lost</option>
              <option value="retired">Retired</option>
            </Select>
            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
              <Button type="button" variant="secondary" onClick={() => setEditingCopy(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={updateCopyMutation.isPending}>
                Update State
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Issue Loan */}
      <Modal isOpen={issueModalOpen} onClose={() => setIssueModalOpen(false)} title="Issue Library Loan" size="md">
        <form onSubmit={submitIssueLoan} className="space-y-4">
          <Select label="Available Copy" required value={issueCopyId} onChange={(e) => setIssueCopyId(e.target.value)}>
            <option value="">Select available copy...</option>
            {availableCopies.map((c: any) => (
              <option key={c._id} value={c._id}>
                {c.accessionNo} — {c.bookId?.title || "Book"}
              </option>
            ))}
          </Select>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Borrower Type"
              value={borrowerType}
              onChange={(e) => {
                setBorrowerType(e.target.value as "student" | "staff");
                setBorrowerId("");
              }}
            >
              <option value="student">Student</option>
              <option value="staff">Staff Member</option>
            </Select>

            <Select label="Borrower" required value={borrowerId} onChange={(e) => setBorrowerId(e.target.value)}>
              <option value="">Select {borrowerType}...</option>
              {borrowerOptions.map((opt: { id: string; label: string }) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Due Date" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <Input
              label="Daily Fine Rate (₹)"
              type="number"
              min="0"
              value={dailyFineRate}
              onChange={(e) => setDailyFineRate(e.target.value)}
            />
          </div>
          <Input label="Notes (optional)" value={loanNotes} onChange={(e) => setLoanNotes(e.target.value)} />
          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
            <Button type="button" variant="secondary" onClick={() => setIssueModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={issueLoanMutation.isPending}>
              Issue Copy
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Deactivate Book */}
      <Modal
        isOpen={Boolean(deactivateBookTarget)}
        onClose={() => setDeactivateBookTarget(null)}
        title="Deactivate Catalog Book"
        size="sm"
      >
        {deactivateBookTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Deactivate <strong>{deactivateBookTarget.title}</strong>? Server governance prevents deactivation if any
              copies are currently issued.
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4">
              <Button variant="secondary" onClick={() => setDeactivateBookTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deactivateBookMutation.isPending}
                onClick={() => deactivateBookMutation.mutate(deactivateBookTarget._id)}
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
