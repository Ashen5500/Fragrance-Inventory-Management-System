"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer, RotateCcw, Ban } from "lucide-react";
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatColomboDateTime, formatLKR, formatML } from "@/lib/format";
import { hasPermission } from "@/lib/domain/rbac";
import type { ReturnCondition, UserRoleCode } from "@/types/database";

export default function SaleDetailClient({
  saleId,
  userRole,
}: {
  saleId: string;
  userRole: UserRoleCode;
}) {
  const [sale, setSale] = React.useState<Record<string, unknown> | null>(null);
  const [returns, setReturns] = React.useState<Array<Record<string, unknown>>>([]);
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [cancelConfirm, setCancelConfirm] = React.useState(false);
  const [returnModal, setReturnModal] = React.useState(false);

  const [retItemId, setRetItemId] = React.useState("");
  const [retCondition, setRetCondition] = React.useState<ReturnCondition>("sealed_resellable");
  const [retRestock, setRetRestock] = React.useState(false);
  const [retDisposition, setRetDisposition] = React.useState<"refund" | "exchange" | "store_credit">("refund");
  const [retAmount, setRetAmount] = React.useState("0");
  const [retReason, setRetReason] = React.useState("");

  const canRefund = hasPermission(userRole, "sales.refund");
  const canCancel = hasPermission(userRole, "sales.cancel");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sales/${saleId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Not found");
      setSale(json.sale);
      setReturns(json.returns ?? []);
      setCanViewProfit(Boolean(json.canViewProfit));
      const firstItem = json.sale.sale_items?.[0];
      if (firstItem) {
        setRetItemId(firstItem.id);
        setRetAmount(String(firstItem.line_total));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load sale");
    } finally {
      setLoading(false);
    }
  }, [saleId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async () => {
    try {
      const res = await fetch(`/api/sales/${saleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", reason: "Cancelled by staff" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Cancel failed");
      toast.success("Sale cancelled and inventory reversed");
      setCancelConfirm(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cancel failed");
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sale) return;
    const items = (sale.sale_items as Array<Record<string, unknown>> | undefined) ?? [];
    const target = items.find((i) => String(i.id) === retItemId);
    if (!target) return;

    try {
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sale_id: saleId,
          disposition: retDisposition,
          reason: retReason,
          items: [
            {
              sale_item_id: target.id,
              product_id: target.product_id,
              quantity: Number(target.quantity),
              ml_returned: Number(target.total_ml ?? 0),
              condition: retCondition,
              restock_approved: retRestock,
              refund_amount: Number(retAmount),
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Return failed");
      toast.success(`Return processed (${json.returnRecord.return_number})`);
      setReturnModal(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Return failed");
    }
  };

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!sale) return <div className="p-6 text-sm">Sale not found.</div>;

  const items = (sale.sale_items as Array<Record<string, unknown>> | undefined) ?? [];
  const payments = (sale.sale_payments as Array<Record<string, unknown>> | undefined) ?? [];
  const cust = Array.isArray(sale.customers) ? sale.customers[0] : sale.customers;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/sales">
            <Button variant="outline" size="sm"><ArrowLeft className="h-4 w-4" /> Back</Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              {String(sale.invoice_number)}
            </h1>
            <p className="text-xs text-[#6E6A63]">
              {formatColomboDateTime(String(sale.sale_date))} · Customer:{" "}
              {String((cust as { name?: string } | null)?.name ?? "Walk-in Customer")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Invoice
          </Button>
          {canRefund && sale.status === "completed" && (
            <Button variant="outline" size="sm" onClick={() => setReturnModal(true)}>
              <RotateCcw className="h-4 w-4" /> Return / Refund
            </Button>
          )}
          {canCancel && sale.status === "completed" && (
            <Button variant="danger" size="sm" onClick={() => setCancelConfirm(true)}>
              <Ban className="h-4 w-4" /> Cancel & Reverse
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Invoice Total</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(Number(sale.total_amount))}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Paid / Due</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(Number(sale.paid_amount))} <span className="text-xs text-[#6E6A63]">({formatLKR(Number(sale.balance_due))} due)</span></div></CardContent></Card>
        {canViewProfit && (
          <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Gross Profit</div><div className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatLKR(Number(sale.gross_profit))}</div></CardContent></Card>
        )}
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Status</div><div className="mt-1"><Badge tone={sale.status === "completed" ? "success" : "danger"}>{String(sale.status)}</Badge></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Line Items</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
              <tr>
                <th className="py-2 pr-4">Item</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Qty / ML</th>
                <th className="py-2 pr-4">Unit Price</th>
                {canViewProfit && <th className="py-2 pr-4">COGS</th>}
                <th className="py-2">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFE9]">
              {items.map((it) => {
                const prod = Array.isArray(it.products) ? it.products[0] : it.products;
                return (
                  <tr key={String(it.id)}>
                    <td className="py-2.5 pr-4 font-medium">{String((prod as { name?: string } | null)?.name ?? "—")}</td>
                    <td className="py-2.5 pr-4 capitalize">{String(it.item_kind).replaceAll("_", " ")}</td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {Number(it.quantity)} {Number(it.total_ml) > 0 && `(${formatML(Number(it.total_ml))})`}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(it.unit_price))}</td>
                    {canViewProfit && <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(it.total_cost))}</td>}
                    <td className="py-2.5 font-medium tabular-nums">{formatLKR(Number(it.line_total))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {payments.map((pm) => {
            const m = Array.isArray(pm.payment_methods) ? pm.payment_methods[0] : pm.payment_methods;
            return (
              <div key={String(pm.id)} className="flex justify-between rounded-lg border border-[#F1EFE9] p-3">
                <span>{String((m as { name?: string } | null)?.name ?? "Payment")} {pm.reference_number ? `· ${String(pm.reference_number)}` : ""}</span>
                <span className="font-semibold tabular-nums">{formatLKR(Number(pm.amount))}</span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {returns.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Returns & Refunds</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {returns.map((r) => (
              <div key={String(r.id)} className="flex justify-between rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                <div>
                  <div className="font-medium">{String(r.return_number)} ({String(r.disposition)})</div>
                  <div className="text-xs text-[#6E6A63]">{String(r.reason)}</div>
                </div>
                <div className="font-semibold tabular-nums">{formatLKR(Number(r.refund_amount))}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={cancelConfirm}
        danger
        title="Cancel & Reverse Sale?"
        message="This will mark the invoice cancelled, preserve the audit record, and reverse sold items back into inventory."
        confirmLabel="Cancel Sale"
        onConfirm={handleCancel}
        onCancel={() => setCancelConfirm(false)}
      />

      <Modal open={returnModal} onClose={() => setReturnModal(false)} title="Process Customer Return">
        <form onSubmit={handleReturn} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Item to Return</label>
            <Select value={retItemId} onChange={(e) => setRetItemId(e.target.value)}>
              {items.map((it) => {
                const prod = Array.isArray(it.products) ? it.products[0] : it.products;
                return (
                  <option key={String(it.id)} value={String(it.id)}>
                    {String((prod as { name?: string } | null)?.name ?? "Item")} — {formatLKR(Number(it.line_total))}
                  </option>
                );
              })}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Returned Item Condition *</label>
            <Select
              value={retCondition}
              onChange={(e) => setRetCondition(e.target.value as ReturnCondition)}
            >
              <option value="sealed_resellable">Sealed & Unopened (Resellable)</option>
              <option value="opened_liquid_usable">Opened (Usable Liquid Only)</option>
              <option value="damaged_non_sellable">Damaged / Non-Sellable</option>
            </Select>
          </div>
          {retCondition !== "damaged_non_sellable" && (
            <div className="flex items-center gap-2">
              <input
                id="restock-ok"
                type="checkbox"
                checked={retRestock}
                onChange={(e) => setRetRestock(e.target.checked)}
              />
              <label htmlFor="restock-ok" className="text-xs font-medium">
                Explicitly approve returning this item into sellable inventory
              </label>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Disposition</label>
              <Select
                value={retDisposition}
                onChange={(e) => setRetDisposition(e.target.value as "refund" | "exchange" | "store_credit")}
              >
                <option value="refund">Cash / Payment Refund</option>
                <option value="store_credit">Customer Store Credit</option>
                <option value="exchange">Exchange</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Refund Amount (LKR)</label>
              <Input type="number" step="0.01" value={retAmount} onChange={(e) => setRetAmount(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Reason *</label>
            <Textarea required rows={2} value={retReason} onChange={(e) => setRetReason(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReturnModal(false)}>Cancel</Button>
            <Button type="submit">Process Return</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
