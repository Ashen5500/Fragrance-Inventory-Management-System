"use client";

import * as React from "react";
import { Plus, CreditCard, BarChart3, Calendar } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { formatColomboDate, formatLKR, getColomboTodayDateString } from "@/lib/format";
import type { GatewayStatus } from "@/lib/payments/gateway";
import type { PaymentMethodAnalysisResult } from "@/lib/domain/payment-analysis";

export default function PaymentsClient({ gateways }: { gateways: GatewayStatus[] }) {
  const todayStr = React.useMemo(() => getColomboTodayDateString(), []);
  const [from, setFrom] = React.useState(() => `${todayStr.slice(0, 7)}-01`);
  const [to, setTo] = React.useState(() => todayStr);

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
  const [analysis, setAnalysis] = React.useState<PaymentMethodAnalysisResult | null>(null);
  const [analysisLoading, setAnalysisLoading] = React.useState(true);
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

  const loadAnalysis = React.useCallback(async () => {
    setAnalysisLoading(true);
    try {
      const res = await fetch(
        `/api/payments/analysis?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to analyze payment methods");
      setAnalysis({ summary: json.summary, rows: json.rows ?? [] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load analysis");
    } finally {
      setAnalysisLoading(false);
    }
  }, [from, to]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    loadAnalysis();
  }, [loadAnalysis]);

  const applyPreset = (preset: "today" | "7d" | "month" | "all") => {
    const today = getColomboTodayDateString();
    if (preset === "today") {
      setFrom(today);
      setTo(today);
    } else if (preset === "7d") {
      const d = new Date(`${today}T12:00:00+05:30`);
      d.setDate(d.getDate() - 6);
      setFrom(d.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }));
      setTo(today);
    } else if (preset === "month") {
      setFrom(`${today.slice(0, 7)}-01`);
      setTo(today);
    } else {
      setFrom("2020-01-01");
      setTo(today);
    }
  };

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
      await Promise.all([load(), loadAnalysis()]);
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
      await Promise.all([load(), loadAnalysis()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const activeRows = (analysis?.rows ?? []).filter(
    (r) => r.totalInflowLkr > 0 || r.totalOutflowLkr > 0 || r.feesLkr > 0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Payments &amp; LKR Channel Analysis
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Analyze LKR inflows and outflows across Cash, Cards, LankaQR, Bank Transfers, and BNPL between any dates.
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

      {/* LKR Payment Method Analysis Section */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#B89246]" />
            LKR Analysis by Payment Method
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#6E6A63]">
              <Calendar className="h-3.5 w-3.5 text-[#B89246]" />
              <span>Between</span>
              <Input
                type="date"
                className="h-8 w-36 text-xs"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
              <span>and</span>
              <Input
                type="date"
                className="h-8 w-36 text-xs"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => applyPreset("today")}>Today</Button>
              <Button size="sm" variant="outline" onClick={() => applyPreset("7d")}>7D</Button>
              <Button size="sm" variant="outline" onClick={() => applyPreset("month")}>Month</Button>
              <Button size="sm" variant="outline" onClick={() => applyPreset("all")}>All</Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {analysisLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : analysis ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-3.5">
                  <div className="text-xs text-[#6E6A63]">POS Sales Collected</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-[#141413]">
                    {formatLKR(analysis.summary.totalPosSalesLkr)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-3.5">
                  <div className="text-xs text-[#6E6A63]">Credit Settlements In</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">
                    {formatLKR(analysis.summary.totalCreditCollectionsLkr)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-3.5">
                  <div className="text-xs text-[#6E6A63]">Outflows (Suppliers + Expenses)</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-amber-700">
                    {formatLKR(analysis.summary.totalOutflowLkr)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAD9B5] bg-[#FBF6EB] p-3.5">
                  <div className="text-xs font-medium text-[#8F6D2B]">Net LKR Cashflow</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-[#141413]">
                    {formatLKR(analysis.summary.netCashflowLkr)}
                  </div>
                </div>
              </div>

              {activeRows.length > 0 && (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeRows}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                      <XAxis dataKey="methodName" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="totalInflowLkr" name="Inflow (LKR)" fill="#B89246" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="totalOutflowLkr" name="Outflow (LKR)" fill="#141413" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                    <tr>
                      <th className="py-2 pr-4">Payment Method</th>
                      <th className="py-2 pr-4">POS Sales (LKR)</th>
                      <th className="py-2 pr-4">Credit In (LKR)</th>
                      <th className="py-2 pr-4">Total Inflow</th>
                      <th className="py-2 pr-4">Share</th>
                      <th className="py-2 pr-4">Suppliers Paid</th>
                      <th className="py-2 pr-4">Expenses Paid</th>
                      <th className="py-2">Net LKR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFE9]">
                    {analysis.rows.map((r) => (
                      <tr key={r.methodId} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-[#141413]">{r.methodName}</div>
                          <div className="text-[11px] uppercase text-[#8A847B]">{r.category}</div>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          <div>{formatLKR(r.posSalesLkr)}</div>
                          <div className="text-[11px] text-[#6E6A63]">{r.posTxCount} txns</div>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.creditCollectionsLkr)}</td>
                        <td className="py-2.5 pr-4 font-medium tabular-nums text-emerald-700">
                          {formatLKR(r.totalInflowLkr)}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          <Badge tone={r.inflowSharePercent > 0 ? "gold" : "neutral"}>
                            {r.inflowSharePercent}%
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.supplierPaidLkr)}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.expensesPaidLkr)}</td>
                        <td
                          className={`py-2.5 font-semibold tabular-nums ${
                            r.netLkr >= 0 ? "text-[#141413]" : "text-red-600"
                          }`}
                        >
                          {formatLKR(r.netLkr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Honest Gateway Integration Status */}
      <div className="grid gap-4 sm:grid-cols-3">
        {gateways.map((gw) => (
          <Card key={gw.provider}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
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
