"use client";

import * as React from "react";
import { Plus, CreditCard } from "lucide-react";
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
import { formatColomboDate, formatLKR } from "@/lib/format";
import type { GatewayStatus } from "@/lib/payments/gateway";

export default function PaymentsClient({ gateways }: { gateways: GatewayStatus[] }) {
  const [data, setData] = React.useState<{
    supplierPayments: Array<Record<string, unknown>>;
    customerPayments: Array<Record<string, unknown>>;
    paymentMethods: Array<{ id: string; name: string; code: string; category: string }>;
    suppliers: Array<{ id: string; name: string; current_balance: number }>;
    customers: Array<{ id: string; name: string; outstanding_balance: number }>;
  }>({
    supplierPayments: [],
    customerPayments: [],
    paymentMethods: [],
    suppliers: [],
    customers: [],
  });
  const [loading, setLoading] = React.useState(true);
  const [supModal, setSupModal] = React.useState(false);
  const [custModal, setCustModal] = React.useState(false);

  const [supForm, setSupForm] = React.useState({
    supplier_id: "",
    amount: "",
    payment_method_id: "",
    reference_number: "",
    is_advance: false,
    notes: "",
  });

  const [custForm, setCustForm] = React.useState({
    customer_id: "",
    amount: "",
    payment_method_id: "",
    reference_number: "",
    notes: "",
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payments/suppliers");
      const json = await res.json();
      setData(json);
      if (json.suppliers?.[0]?.id) setSupForm((f) => ({ ...f, supplier_id: json.suppliers[0].id }));
      if (json.customers?.[0]?.id) setCustForm((f) => ({ ...f, customer_id: json.customers[0].id }));
      if (json.paymentMethods?.[0]?.id) {
        setSupForm((f) => ({ ...f, payment_method_id: json.paymentMethods[0].id }));
        setCustForm((f) => ({ ...f, payment_method_id: json.paymentMethods[0].id }));
      }
    } catch {
      toast.error("Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const submitSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/payments/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...supForm, amount: Number(supForm.amount) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      toast.success("Supplier payment recorded");
      setSupModal(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const submitCustomerPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/payments/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...custForm, amount: Number(custForm.amount) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      toast.success("Customer payment recorded");
      setCustModal(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Payments & Gateways
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Reconcile supplier payables, customer credit settlements, and payment gateway status.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setCustModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Receive Customer Payment
          </Button>
          <Button variant="primary" size="sm" onClick={() => setSupModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Pay Supplier
          </Button>
        </div>
      </div>

      {/* Honest Gateway Integration Status */}
      <div className="grid gap-4 sm:grid-cols-3">
        {gateways.map((gw) => (
          <Card key={gw.provider}>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-[#B89246]" />
                  {gw.displayName}
                </span>
                <Badge tone={gw.configured ? "success" : "warning"}>
                  {gw.configured ? gw.mode.toUpperCase() : "Manual Only"}
                </Badge>
              </div>
              <p className="text-xs text-[#6E6A63]">{gw.notes}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Supplier Payments</CardTitle></CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-48 w-full" /> : data.supplierPayments.length === 0 ? (
              <p className="text-xs text-[#8A847B]">No supplier payments recorded.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {data.supplierPayments.map((p) => {
                  const sup = Array.isArray(p.suppliers) ? p.suppliers[0] : p.suppliers;
                  return (
                    <div key={String(p.id)} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3">
                      <div>
                        <div className="font-medium">{String((sup as { name?: string } | null)?.name ?? "—")}</div>
                        <div className="text-xs text-[#6E6A63]">{String(p.payment_number)} · {formatColomboDate(String(p.payment_date))}</div>
                      </div>
                      <div className="font-semibold tabular-nums">{formatLKR(Number(p.amount))}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Customer Credit Payments</CardTitle></CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-48 w-full" /> : data.customerPayments.length === 0 ? (
              <p className="text-xs text-[#8A847B]">No customer credit settlements recorded.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {data.customerPayments.map((p) => {
                  const cust = Array.isArray(p.customers) ? p.customers[0] : p.customers;
                  return (
                    <div key={String(p.id)} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3">
                      <div>
                        <div className="font-medium">{String((cust as { name?: string } | null)?.name ?? "—")}</div>
                        <div className="text-xs text-[#6E6A63]">{String(p.payment_number)} · {formatColomboDate(String(p.payment_date))}</div>
                      </div>
                      <div className="font-semibold tabular-nums text-emerald-700">{formatLKR(Number(p.amount))}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={supModal} onClose={() => setSupModal(false)} title="Record Supplier Payment">
        <form onSubmit={submitSupplierPayment} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Supplier</label>
            <Select value={supForm.supplier_id} onChange={(e) => setSupForm({ ...supForm, supplier_id: e.target.value })}>
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} (Due: {formatLKR(s.current_balance)})</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Amount (LKR)</label><Input required type="number" step="0.01" value={supForm.amount} onChange={(e) => setSupForm({ ...supForm, amount: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Method</label><Select value={supForm.payment_method_id} onChange={(e) => setSupForm({ ...supForm, payment_method_id: e.target.value })}>{data.paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Reference #</label><Input value={supForm.reference_number} onChange={(e) => setSupForm({ ...supForm, reference_number: e.target.value })} /></div>
          <div className="flex items-center gap-2"><input id="adv" type="checkbox" checked={supForm.is_advance} onChange={(e) => setSupForm({ ...supForm, is_advance: e.target.checked })} /><label htmlFor="adv" className="text-xs">Advance payment</label></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSupModal(false)}>Cancel</Button><Button type="submit">Save Payment</Button></div>
        </form>
      </Modal>

      <Modal open={custModal} onClose={() => setCustModal(false)} title="Receive Customer Credit Payment">
        <form onSubmit={submitCustomerPayment} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Customer</label>
            <Select value={custForm.customer_id} onChange={(e) => setCustForm({ ...custForm, customer_id: e.target.value })}>
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} (Due: {formatLKR(c.outstanding_balance)})</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Amount (LKR)</label><Input required type="number" step="0.01" value={custForm.amount} onChange={(e) => setCustForm({ ...custForm, amount: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Method</label><Select value={custForm.payment_method_id} onChange={(e) => setCustForm({ ...custForm, payment_method_id: e.target.value })}>{data.paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Reference #</label><Input value={custForm.reference_number} onChange={(e) => setCustForm({ ...custForm, reference_number: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCustModal(false)}>Cancel</Button><Button type="submit">Record Payment</Button></div>
        </form>
      </Modal>
    </div>
  );
}
