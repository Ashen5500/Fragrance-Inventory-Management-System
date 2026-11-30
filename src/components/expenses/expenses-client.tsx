"use client";

import * as React from "react";
import { Plus } from "lucide-react";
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
  Textarea,
} from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatColomboDate, formatLKR } from "@/lib/format";

interface ExpenseRow {
  id: string;
  expense_number: string;
  expense_date: string;
  description: string;
  amount: number;
  reference_number: string | null;
  expense_categories?: { name: string } | null;
  payment_methods?: { name: string } | null;
}

export default function ExpensesClient() {
  const [expenses, setExpenses] = React.useState<ExpenseRow[]>([]);
  const [categories, setCategories] = React.useState<Array<{ id: string; name: string }>>([]);
  const [methods, setMethods] = React.useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [form, setForm] = React.useState({
    expense_date: new Date().toISOString().slice(0, 10),
    category_id: "",
    description: "",
    amount: "",
    payment_method_id: "",
    reference_number: "",
    notes: "",
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/expenses");
      const json = await res.json();
      setExpenses(json.expenses ?? []);
      setCategories(json.categories ?? []);
      setMethods(json.paymentMethods ?? []);
      if (json.categories?.[0]?.id) setForm((f) => ({ ...f, category_id: json.categories[0].id }));
      if (json.paymentMethods?.[0]?.id) setForm((f) => ({ ...f, payment_method_id: json.paymentMethods[0].id }));
    } catch {
      toast.error("Failed to load expenses");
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
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      toast.success("Expense recorded");
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const thisMonthPrefix = new Date().toISOString().slice(0, 7);
  const monthlyTotal = expenses
    .filter((e) => e.expense_date.startsWith(thisMonthPrefix))
    .reduce((s, e) => s + Number(e.amount), 0);

  const columns: ColumnDef<ExpenseRow>[] = [
    {
      key: "date",
      header: "Date / #",
      sortValue: (e) => e.expense_date,
      render: (e) => (
        <div>
          <div className="font-medium">{e.expense_number}</div>
          <div className="text-xs text-[#6E6A63]">{formatColomboDate(e.expense_date)}</div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (e) => <Badge tone="neutral">{e.expense_categories?.name ?? "Other"}</Badge>,
    },
    {
      key: "description",
      header: "Description",
      render: (e) => e.description,
    },
    {
      key: "method",
      header: "Method",
      render: (e) => e.payment_methods?.name ?? "—",
    },
    {
      key: "amount",
      header: "Amount",
      sortValue: (e) => e.amount,
      render: (e) => <span className="font-semibold tabular-nums">{formatLKR(e.amount)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">Expenses</h1>
          <p className="text-xs text-[#6E6A63]">Track showroom rent, utilities, marketing, courier fees, and payroll.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> Record Expense
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">This Month&apos;s Expenses</div><div className="mt-1 text-2xl font-semibold tabular-nums">{formatLKR(monthlyTotal)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Total Logged Entries</div><div className="mt-1 text-2xl font-semibold tabular-nums">{expenses.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">All-Time Recorded</div><div className="mt-1 text-2xl font-semibold tabular-nums">{formatLKR(expenses.reduce((s, e) => s + Number(e.amount), 0))}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Expense Ledger</CardTitle></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-48 w-full" /> : (
            <DataTable
              data={expenses}
              columns={columns}
              searchPlaceholder="Search expense description or #..."
              searchFilter={(e, q) =>
                e.description.toLowerCase().includes(q) ||
                e.expense_number.toLowerCase().includes(q)
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Business Expense">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Date</label><Input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Category</label><Select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Description *</label><Input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Amount (LKR) *</label><Input required type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Payment Method</label><Select value={form.payment_method_id} onChange={(e) => setForm({ ...form, payment_method_id: e.target.value })}>{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Reference #</label><Input value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Notes</label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit">Save Expense</Button></div>
        </form>
      </Modal>
    </div>
  );
}
