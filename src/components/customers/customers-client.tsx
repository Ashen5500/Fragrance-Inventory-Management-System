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
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatLKR } from "@/lib/format";
import type { Customer } from "@/types/database";

export default function CustomersClient() {
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    name: "",
    phone: "",
    whatsapp_number: "",
    email: "",
    address: "",
    birthday: "",
    customer_type: "retail",
    credit_limit: "0",
    notes: "",
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/customers");
      const json = await res.json();
      setCustomers(json.customers ?? []);
    } catch {
      toast.error("Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, credit_limit: Number(form.credit_limit) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      toast.success("Customer added");
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const columns: ColumnDef<Customer>[] = [
    {
      key: "name",
      header: "Customer",
      sortValue: (c) => c.name,
      render: (c) => (
        <Link href={`/customers/${c.id}`} className="group block">
          <div className="font-medium group-hover:text-[#B89246]">{c.name}</div>
          <div className="text-xs text-[#6E6A63]">{c.code} · {c.phone ?? c.email ?? "—"}</div>
        </Link>
      ),
    },
    {
      key: "type",
      header: "Segment",
      render: (c) => <Badge tone={c.customer_type === "vip" ? "gold" : "neutral"}>{c.customer_type.toUpperCase()}</Badge>,
    },
    {
      key: "points",
      header: "Loyalty Points",
      sortValue: (c) => c.loyalty_points,
      render: (c) => <span className="tabular-nums">{c.loyalty_points} pts</span>,
    },
    {
      key: "credit",
      header: "Outstanding Credit",
      sortValue: (c) => c.outstanding_balance,
      render: (c) => (
        <span className={`tabular-nums font-medium ${c.outstanding_balance > 0 ? "text-amber-700" : ""}`}>
          {formatLKR(c.outstanding_balance)}
        </span>
      ),
    },
    {
      key: "store_credit",
      header: "Store Credit",
      render: (c) => <span className="tabular-nums text-emerald-700">{formatLKR(c.store_credit)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">Customers</h1>
          <p className="text-xs text-[#6E6A63]">
            Manage Retail, Wholesale, Corporate & VIP clients, loyalty points, and credit limits.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Customer
        </Button>
      </div>

      <Card>
        <CardContent className="p-5">
          {loading ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <DataTable
              data={customers}
              columns={columns}
              searchPlaceholder="Search name, code, phone..."
              searchFilter={(c, q) =>
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                (c.phone ?? "").toLowerCase().includes(q)
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Customer" maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
          <div><label className="mb-1 block text-xs font-medium">Name *</label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Segment</label><Select value={form.customer_type} onChange={(e) => setForm({ ...form, customer_type: e.target.value })}><option value="retail">Retail</option><option value="vip">VIP</option><option value="wholesale">Wholesale</option><option value="corporate">Corporate</option></Select></div>
          <div><label className="mb-1 block text-xs font-medium">Phone</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">WhatsApp</label><Input value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Email</label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Birthday</label><Input type="date" value={form.birthday} onChange={(e) => setForm({ ...form, birthday: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Credit Limit (LKR)</label><Input type="number" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Address</label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className="mb-1 block text-xs font-medium">Notes</label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="sm:col-span-2 flex justify-end gap-2"><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit">Save Customer</Button></div>
        </form>
      </Modal>
    </div>
  );
}
