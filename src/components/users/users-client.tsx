"use client";

import * as React from "react";
import { Plus, Shield } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { formatColomboDateTime } from "@/lib/format";

export default function UsersClient() {
  const [users, setUsers] = React.useState<Array<Record<string, unknown>>>([]);
  const [roles, setRoles] = React.useState<Array<{ id: string; code: string; name: string }>>([]);
  const [auditLogs, setAuditLogs] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [form, setForm] = React.useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    role_id: "",
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load users");
      setUsers(json.users ?? []);
      setRoles(json.roles ?? []);
      setAuditLogs(json.auditLogs ?? []);
      if (json.roles?.[0]?.id) setForm((f) => ({ ...f, role_id: json.roles[0].id }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create user");
      toast.success("Staff user created");
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const toggleActive = async (userId: string, roleId: string, isActive: boolean) => {
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, role_id: roleId, is_active: !isActive }),
      });
      if (!res.ok) throw new Error("Update failed");
      toast.success("User updated");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            User Management & Audit Logs
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Role-based access control (Admin, Manager, Cashier, Inventory Staff, Accountant) and immutable audit trail.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> Provision Staff User
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Shield className="h-4 w-4 text-[#B89246]" /> Staff Accounts</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-44 w-full" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFE9]">
                  {users.map((u) => {
                    const role = Array.isArray(u.user_roles) ? u.user_roles[0] : u.user_roles;
                    return (
                      <tr key={String(u.id)}>
                        <td className="py-2.5 pr-4 font-medium">{String(u.full_name)}</td>
                        <td className="py-2.5 pr-4 text-[#6E6A63]">{String(u.email)}</td>
                        <td className="py-2.5 pr-4"><Badge tone="gold">{String((role as { name?: string } | null)?.name ?? "—")}</Badge></td>
                        <td className="py-2.5 pr-4"><Badge tone={u.is_active ? "success" : "danger"}>{u.is_active ? "Active" : "Disabled"}</Badge></td>
                        <td className="py-2.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleActive(String(u.id), String(u.role_id), Boolean(u.is_active))}
                          >
                            {u.is_active ? "Disable" : "Enable"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>System Audit Logs</CardTitle></CardHeader>
        <CardContent>
          <div className="max-h-96 overflow-y-auto space-y-2 text-xs">
            {auditLogs.map((log) => {
              const u = Array.isArray(log.users) ? log.users[0] : log.users;
              return (
                <div key={String(log.id)} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5">
                  <div>
                    <span className="font-semibold uppercase text-[#8F6D2B]">{String(log.module)}</span>{" "}
                    · <span className="font-medium">{String(log.action)}</span>
                    <div className="text-[#6E6A63]">
                      By {String((u as { full_name?: string } | null)?.full_name ?? "System")} · Record: {String(log.record_id ?? "—")}
                    </div>
                  </div>
                  <span className="text-[#6E6A63]">{formatColomboDateTime(String(log.created_at))}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision New Staff Account">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div><label className="mb-1 block text-xs font-medium">Full Name *</label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Email *</label><Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Temporary Password *</label><Input required type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Phone</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div>
            <label className="mb-1 block text-xs font-medium">Role *</label>
            <Select value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
