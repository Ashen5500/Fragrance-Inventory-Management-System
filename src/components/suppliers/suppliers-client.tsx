"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatLKR } from "@/lib/format";
import type { Supplier } from "@/types/database";

export default function SuppliersClient() {
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({
    code: "",
    name: "",
    company: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
    country: "Sri Lanka",
    payment_terms: "Net 30",
    credit_limit: "0",
    opening_balance: "0",
    notes: "",
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/suppliers");
      const json = await res.json();
      setSuppliers(json.suppliers ?? []);
    } catch {
      toast.error("Failed to load suppliers");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          credit_limit: Number(form.credit_limit),
          opening_balance: Number(form.opening_balance),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add supplier");
      toast.success("Supplier added");
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Supplier>[] = [
    {
      key: "name",
      header: "Supplier",
      sortValue: (s) => s.name,
      render: (s) => (
        <Link href={`/suppliers/${s.id}`} className="group block">
          <div className="font-medium group-hover:text-[#B89246]">{s.name}</div>
          <div className="text-xs text-[#6E6A63]">
            {s.code} {s.company ? `· ${s.company}` : ""}
          </div>
        </Link>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (s) => (
        <div className="text-xs">
          <div>{s.contact_person ?? "—"}</div>
          <div className="text-[#6E6A63]">{s.phone ?? s.email ?? "—"}</div>
        </div>
      ),
    },
    {
      key: "country",
      header: "Country / Terms",
      render: (s) => (
        <div className="text-xs">
          <div>{s.country ?? "—"}</div>
          <div className="text-[#6E6A63]">{s.payment_terms ?? "—"}</div>
        </div>
      ),
    },
    {
      key: "balance",
      header: "Outstanding Balance",
      sortValue: (s) => s.current_balance,
      render: (s) => (
        <span
          className={`tabular-nums font-medium ${
            s.current_balance > 0 ? "text-amber-700" : "text-[#141413]"
          }`}
        >
          {formatLKR(s.current_balance)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <Badge tone={s.is_active ? "success" : "neutral"}>
          {s.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">Suppliers</h1>
          <p className="text-xs text-[#6E6A63]">
            Manage perfume distributors, credit limits, statements, and outstanding balances.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Supplier
        </Button>
      </div>

      <Card>
        <CardContent className="p-5">
          {loading ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <DataTable
              data={suppliers}
              columns={columns}
              searchPlaceholder="Search supplier name, code, company..."
              searchFilter={(s, q) =>
                s.name.toLowerCase().includes(q) ||
                s.code.toLowerCase().includes(q) ||
                (s.company ?? "").toLowerCase().includes(q)
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Supplier" maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Code *</label>
            <Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SUP-004" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier Name *</label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Company</label>
            <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Contact Person</label>
            <Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Phone</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Email</label>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Country</label>
            <Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Payment Terms</label>
            <Input value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Credit Limit (LKR)</label>
            <Input type="number" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Opening Balance (LKR)</label>
            <Input type="number" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Notes</label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Create Supplier"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
