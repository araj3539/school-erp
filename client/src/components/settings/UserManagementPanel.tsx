import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3, KeyRound, Plus, RefreshCw, Shield, UserCheck, UserX } from "lucide-react";
import { UserRole } from "@school-erp/shared";
import api from "../../lib/api";
import { useAuth } from "../../hooks";
import { formatDate } from "../../utils";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardContent, CardHeader } from "../ui/Card";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Table } from "../ui/Table";

interface UserRecord {
  _id: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLogin?: string;
  createdAt?: string;
}

const ROLE_LABELS: Record<string, string> = {
  [UserRole.SUPER_ADMIN]: "Super Admin",
  [UserRole.SUPPORT_ADMIN]: "Support Admin",
  [UserRole.PRINCIPAL]: "Principal",
  [UserRole.ACCOUNTANT]: "Accountant",
  [UserRole.TEACHER]: "Teacher",
  [UserRole.STUDENT]: "Student",
  [UserRole.PARENT]: "Parent",
};

const ROLE_BADGE_VARIANT: Record<string, "default" | "info" | "warning" | "success" | "danger"> = {
  [UserRole.SUPER_ADMIN]: "danger",
  [UserRole.PRINCIPAL]: "info",
  [UserRole.ACCOUNTANT]: "warning",
  [UserRole.TEACHER]: "success",
  [UserRole.STUDENT]: "default",
  [UserRole.PARENT]: "default",
};

const createUserFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.nativeEnum(UserRole),
  isActive: z.boolean().default(true),
});

const editUserFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  role: z.nativeEnum(UserRole),
  isActive: z.boolean(),
});

type CreateUserForm = z.infer<typeof createUserFormSchema>;
type EditUserForm = z.infer<typeof editUserFormSchema>;

function getApiError(error: unknown): string {
  const err = error as { response?: { data?: { message?: string; error?: string } }; message?: string } | undefined;
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || "Something went wrong.";
}

export function UserManagementPanel({ onNotice }: { onNotice?: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const { user: currentUser, hasPermission } = useAuth();
  const canWrite = hasPermission("users:write");
  const isSuperAdmin = currentUser?.role === UserRole.SUPER_ADMIN;

  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const assignableRoles = useMemo(() => {
    const base = [UserRole.ACCOUNTANT, UserRole.TEACHER, UserRole.STUDENT, UserRole.PARENT];
    return isSuperAdmin ? [UserRole.PRINCIPAL, ...base] : base;
  }, [isSuperAdmin]);

  const usersQuery = useQuery({
    queryKey: ["tenantUsers", page, roleFilter, statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: 15 };
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.isActive = statusFilter;
      return (await api.get("/auth/users", { params })).data as {
        data: UserRecord[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    },
  });

  const createForm = useForm<CreateUserForm>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: { email: "", password: "", role: UserRole.TEACHER, isActive: true },
  });

  const editForm = useForm<EditUserForm>({
    resolver: zodResolver(editUserFormSchema),
    defaultValues: { email: "", role: UserRole.TEACHER, isActive: true },
  });

  const createMutation = useMutation({
    mutationFn: async (values: CreateUserForm) => (await api.post("/auth/users", values)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenantUsers"] });
      setCreateOpen(false);
      setFormError(null);
      createForm.reset({ email: "", password: "", role: UserRole.TEACHER, isActive: true });
      onNotice?.("School user account created.");
    },
    onError: (err) => setFormError(getApiError(err)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Partial<EditUserForm> }) =>
      (await api.put(`/auth/users/${id}`, values)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenantUsers"] });
      setEditingUser(null);
      setFormError(null);
      onNotice?.("User account updated.");
    },
    onError: (err) => setFormError(getApiError(err)),
  });

  const users = usersQuery.data?.data || [];
  const pagination = usersQuery.data?.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 };
  const currentUserId = currentUser?._id;

  function openEdit(record: UserRecord) {
    setFormError(null);
    setEditingUser(record);
    editForm.reset({ email: record.email, role: record.role, isActive: record.isActive });
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Users &amp; access control</h2>
              <p className="mt-1 text-sm text-slate-500">
                Manage login accounts, staff permissions, and account activation for this school.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => usersQuery.refetch()}
                disabled={usersQuery.isFetching}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${usersQuery.isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              {canWrite && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setFormError(null);
                    createForm.reset({ email: "", password: "", role: UserRole.TEACHER, isActive: true });
                    setCreateOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  New user
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter users by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="input h-9 w-auto min-w-[160px] py-1 text-sm"
            >
              <option value="">All roles</option>
              {Object.values(UserRole)
                .filter((r) => r !== UserRole.SUPER_ADMIN && r !== UserRole.SUPPORT_ADMIN)
                .map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role] || role}
                  </option>
                ))}
            </select>

            <select
              aria-label="Filter users by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              className="input h-9 w-auto min-w-[140px] py-1 text-sm"
            >
              <option value="">All statuses</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </select>

            <span className="ml-auto text-xs font-medium text-slate-500">
              {pagination.total} account{pagination.total === 1 ? "" : "s"}
            </span>
          </div>

          {usersQuery.isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
              {getApiError(usersQuery.error)}
            </div>
          ) : (
            <Table
              data={users}
              isLoading={usersQuery.isLoading}
              keyExtractor={(item) => item._id}
              emptyMessage="No user accounts match the current filter."
              columns={[
                {
                  key: "email",
                  header: "Email",
                  render: (item) => (
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900">{item.email}</span>
                      {item._id === currentUserId && <Badge variant="info">You</Badge>}
                    </div>
                  ),
                },
                {
                  key: "role",
                  header: "Role",
                  render: (item) => (
                    <Badge variant={ROLE_BADGE_VARIANT[item.role] || "default"}>
                      {ROLE_LABELS[item.role] || item.role}
                    </Badge>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (item) => (
                    <Badge variant={item.isActive ? "success" : "danger"}>
                      {item.isActive ? "Active" : "Inactive"}
                    </Badge>
                  ),
                },
                {
                  key: "lastLogin",
                  header: "Last sign-in",
                  render: (item) => (
                    <span className="text-xs text-slate-500">
                      {item.lastLogin ? formatDate(item.lastLogin) : "Never"}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (item) => {
                    const isSelf = item._id === currentUserId;
                    const protectedRole =
                      !isSuperAdmin &&
                      (item.role === UserRole.PRINCIPAL ||
                        item.role === UserRole.SUPER_ADMIN ||
                        item.role === UserRole.SUPPORT_ADMIN);

                    if (!canWrite || protectedRole) {
                      return <span className="text-xs text-slate-400">Protected</span>;
                    }

                    return (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(item)}
                          disabled={isSelf}
                          title={isSelf ? "Use the Audit & security tab to update your own credentials" : "Edit user"}
                        >
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {!isSelf && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={item.isActive ? "text-amber-700 hover:bg-amber-50" : "text-emerald-700 hover:bg-emerald-50"}
                            onClick={() => updateMutation.mutate({ id: item._id, values: { isActive: !item.isActive } })}
                            disabled={updateMutation.isPending}
                          >
                            {item.isActive ? (
                              <>
                                <UserX className="mr-1 h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="mr-1 h-3.5 w-3.5" />
                                Reactivate
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create school user account" size="md">
        <form onSubmit={createForm.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4">
          <Input
            label="Email address"
            type="email"
            placeholder="staff@school.edu"
            leftIcon={<Shield className="h-4 w-4" />}
            {...createForm.register("email")}
            error={createForm.formState.errors.email?.message}
          />
          <Input
            label="Temporary password"
            type="password"
            placeholder="Minimum 8 characters"
            leftIcon={<KeyRound className="h-4 w-4" />}
            {...createForm.register("password")}
            error={createForm.formState.errors.password?.message}
          />
          <Select label="Role" {...createForm.register("role")} error={createForm.formState.errors.role?.message}>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role] || role}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input type="checkbox" {...createForm.register("isActive")} className="h-4 w-4 rounded border-slate-300" />
            Account active immediately
          </label>
          {formError && (
            <p className="text-sm text-red-600" role="alert">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating…" : "Create user"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editingUser)} onClose={() => setEditingUser(null)} title="Edit user access" size="md">
        <form
          onSubmit={editForm.handleSubmit((data) => {
            if (!editingUser) return;
            updateMutation.mutate({ id: editingUser._id, values: data });
          })}
          className="space-y-4"
        >
          <Input
            label="Email address"
            type="email"
            {...editForm.register("email")}
            error={editForm.formState.errors.email?.message}
          />
          <Select label="Role" {...editForm.register("role")} error={editForm.formState.errors.role?.message}>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role] || role}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input type="checkbox" {...editForm.register("isActive")} className="h-4 w-4 rounded border-slate-300" />
            Account active
          </label>
          {formError && (
            <p className="text-sm text-red-600" role="alert">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
