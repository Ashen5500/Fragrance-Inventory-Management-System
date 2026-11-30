"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { formatColomboDate, formatLKR } from "@/lib/format";
import type { Supplier } from "@/types/database";

export default function SupplierDetailClient({ supplierId }: { supplierId: string }) {
  const [supplier, setSupplier] = React.useState<Supplier | null>(null);
  const [purchases, setPurchases] = React.useState<Array<Record<string, unknown>>>([]);
  const [payments, setPayments] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch(`/api/suppliers/${supplierId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setSupplier(d.supplier);
        setPurchases(d.purchases ?? []);
        setPayments(d.payments ?? []);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [supplierId]);

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!supplier) return <div className="p-6 text-sm">Supplier not found.</div>;

  const totalPurchased = purchases.reduce((s, p) => s + Number(p.total_amount ?? 0), 0);
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/suppliers">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">{supplier.name}</h1>
            <p className="text-xs text-[#6E6A63]">
              {supplier.code} · {supplier.company ?? supplier.country} · {supplier.payment_terms}
            </p>
          </div>
        </div>
        <Link href="/payments">
          <Button variant="gold" size="sm">Record Supplier Payment</Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Total Purchased</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(totalPurchased)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Total Paid</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(totalPaid)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Current Outstanding</div><div className="mt-1 text-xl font-semibold tabular-nums text-amber-700">{formatLKR(supplier.current_balance)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Credit Limit</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(supplier.credit_limit)}</div></CardContent></Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Purchase History</CardTitle></CardHeader>
          <CardContent>
            {purchases.length === 0 ? <p className="text-xs text-[#8A847B]">No purchases yet.</p> : (
              <div className="space-y-2 text-sm">
                {purchases.map((p) => (
                  <Link key={String(p.id)} href={`/purchases/${p.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3 hover:bg-[#FAF9F6]">
                    <div>
                      <div className="font-medium">{String(p.purchase_number)}</div>
                      <div className="text-xs text-[#6E6A63]">{formatColomboDate(String(p.purchase_date))}</div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-medium">{formatLKR(Number(p.total_amount))}</div>
                      <Badge tone={Number(p.outstanding_amount) > 0 ? "warning" : "success"}>
                        Due: {formatLKR(Number(p.outstanding_amount))}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Supplier Payments</CardTitle></CardHeader>
          <CardContent>
            {payments.length === 0 ? <p className="text-xs text-[#8A847B]">No payments recorded.</p> : (
              <div className="space-y-2 text-sm">
                {payments.map((pm) => (
                  <div key={String(pm.id)} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3">
                    <div>
                      <div className="font-medium">{String(pm.payment_number)}</div>
                      <div className="text-xs text-[#6E6A63]">{formatColomboDate(String(pm.payment_date))}</div>
                    </div>
                    <div className="font-semibold tabular-nums text-emerald-700">
                      {formatLKR(Number(pm.amount))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
