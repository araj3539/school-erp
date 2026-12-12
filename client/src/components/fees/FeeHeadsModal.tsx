import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Power, Tag } from "lucide-react";
import api from "../../lib/api";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { extractApiError } from "./feeOperationsHelpers";

export interface FeeHeadRecord {
  _id: string;
  name: string;
  code: string;
  kind: "one_time" | "recurring" | "optional";
  category: "tuition" | "admission" | "exam" | "transport" | "uniform" | "books" | "activity" | "other";
  description?: string;
  isActive: boolean;
}

const HEAD_CATEGORIES = [
  "tuition",
  "admission",
  "exam",
  "transport",
  "uniform",
  "books",
  "activity",
  "other",
] as const;

export function FeeHeadsModal({
  isOpen,
  onClose,
  heads,
  canWrite,
  onNotice,
}: {
  isOpen: boolean;
  onClose: () => void;
  heads: FeeHeadRecord[];
  canWrite: boolean;
  onNotice?: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"one_time" | "recurring" | "optional">("recurring");
  const [category, setCategory] = useState<(typeof HEAD_CATEGORIES)[number]>("tuition");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post("/fees/heads", {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          kind,
          category,
          ...(description.trim() ? { description: description.trim() } : {}),
        })
      ).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fo", "heads"] });
      setName("");
      setCode("");
      setDescription("");
      setError(null);
      onNotice?.("Fee head created.");
    },
    onError: (err) => setError(extractApiError(err, "Unable to create fee head.")),
  });

  const toggleMutation = useMutation({
    mutationFn: async (head: FeeHeadRecord) =>
      (await api.patch(`/fees/heads/${head._id}`, { isActive: !head.isActive })).data,
    onSuccess: (_, head) => {
      queryClient.invalidateQueries({ queryKey: ["fo", "heads"] });
      onNotice?.(`Fee head ${head.name} ${head.isActive ? "deactivated" : "activated"}.`);
    },
    onError: (err) => setError(extractApiError(err, "Unable to update fee head.")),
  });

  const canCreate = name.trim().length >= 2 && /^[A-Za-z0-9_-]{2,40}$/.test(code.trim());

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Fee heads catalog" size="lg">
      <div className="space-y-5">
        {canWrite && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Plus className="h-4 w-4 text-primary-600" />
              Add new fee head
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Head name"
                placeholder="e.g., Tuition Fee"
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!code) {
                    const suggested = val
                      .trim()
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, "_")
                      .replace(/^_|_$/g, "")
                      .slice(0, 20);
                    if (suggested.length >= 2) setCode(suggested);
                  }
                }}
              />
              <Input
                label="Code"
                placeholder="e.g., TUITION_2026"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                hint="2-40 characters: letters, numbers, _ or -"
              />
              <Select label="Billing kind" value={kind} onChange={(e) => setKind(e.target.value as any)}>
                <option value="recurring">Recurring</option>
                <option value="one_time">One-time</option>
                <option value="optional">Optional</option>
              </Select>
              <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as any)}>
                {HEAD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </Select>
              <Input
                label="Description (optional)"
                placeholder="Appears on itemized fee ledgers"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="sm:col-span-2"
              />
            </div>

            {error && (
              <p className="text-sm text-red-600" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={!canCreate || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? "Creating…" : "Create fee head"}
              </Button>
            </div>
          </div>
        )}

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {heads.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No fee heads configured yet.</p>
          ) : (
            heads.map((head) => (
              <div
                key={head._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-primary-600" />
                    <span className="font-semibold text-slate-900">{head.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                      {head.code}
                    </span>
                    <Badge variant={head.isActive ? "success" : "default"}>
                      {head.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 capitalize">
                    {head.kind.replace(/_/g, " ")} · {head.category}
                    {head.description ? ` · ${head.description}` : ""}
                  </p>
                </div>
                {canWrite && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={toggleMutation.isPending}
                    onClick={() => toggleMutation.mutate(head)}
                  >
                    <Power className="mr-1.5 h-3.5 w-3.5" />
                    {head.isActive ? "Disable" : "Enable"}
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
