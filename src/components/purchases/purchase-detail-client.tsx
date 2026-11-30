"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { formatColomboDate, formatLKR, formatML } from "@/lib/format";

export default function PurchaseDetailClient({ purchaseId }: { purchaseId: string }) {
  const [purchase, setPurchase] = React.useState<Record<string, unknown> | null>(null);
  const [payments, setPayments] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch(`/api/purchases/${purchaseId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setPurchase(d.purchase);
        setPayments(d.payments ?? []);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [purchaseId]);

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!purchase) return <div className="p-6 text-sm">Purchase not found.</div>;

  const sup = Array.isArray(purchase.suppliers) ? purchase.suppliers[0] : purchase.suppliers;
  const items = (purchase.purchase_items as Array<Record<string, unknown>> | undefined) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/purchases">
            <Button variant="outline" size="sm"><ArrowLeft className="h-4 w-4" /> Back</Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              {String(purchase.purchase_number)}
            </h1>
            <p className="text-xs text-[#6E6A63]">
              Supplier: {String((sup as { name?: string } | null)?.name ?? "—")} · {formatColomboDate(String(purchase.purchase_date))}
            </p>
          </div>
        </div>
        <Badge tone="success">{String(purchase.status)}</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Total Amount</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(Number(purchase.total_amount))}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Paid</div><div className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatLKR(Number(purchase.paid_amount))}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Outstanding</div><div className="mt-1 text-xl font-semibold tabular-nums text-amber-700">{formatLKR(Number(purchase.outstanding_amount))}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Invoice #</div><div className="mt-1 text-xl font-semibold">{String(purchase.invoice_number ?? "—")}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Received Items & Landed Cost Breakdown</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                <tr>
                  <th className="py-2 pr-4">Product</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4">Qty / ML</th>
                  <th className="py-2 pr-4">Allocated Extra</th>
                  <th className="py-2 pr-4">Effective Cost / ML</th>
                  <th className="py-2">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFE9]">
                {items.map((it) => {
                  const prod = Array.isArray(it.products) ? it.products[0] : it.products;
                  return (
                    <tr key={String(it.id)}>
                      <td className="py-2.5 pr-4 font-medium">{String((prod as { name?: string } | null)?.name ?? "—")}</td>
                      <td className="py-2.5 pr-4 capitalize">{String(it.entry_mode).replace("_", " ")}</td>
                      <td className="py-2.5 pr-4 tabular-nums">
                        {Number(it.received_qty)} · {formatML(Number(it.received_ml))}
                      </td>
                      <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(it.allocated_extra_cost))}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(it.effective_cost_per_ml))}</td>
                      <td className="py-2.5 font-medium tabular-nums">{formatLKR(Number(it.total_cost))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {payments.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Payments Applied</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {payments.map((pm) => (
              <div key={String(pm.id)} className="flex justify-between rounded-lg border border-[#F1EFE9] p-3">
                <span>{String(pm.payment_number)} · {formatColomboDate(String(pm.payment_date))}</span>
                <span className="font-semibold tabular-nums">{formatLKR(Number(pm.amount))}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
