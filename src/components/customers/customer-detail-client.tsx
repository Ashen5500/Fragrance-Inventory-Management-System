"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { formatColomboDateTime, formatLKR } from "@/lib/format";
import type { Customer } from "@/types/database";

export default function CustomerDetailClient({ customerId }: { customerId: string }) {
  const [customer, setCustomer] = React.useState<Customer | null>(null);
  const [sales, setSales] = React.useState<Array<Record<string, unknown>>>([]);
  const [analytics, setAnalytics] = React.useState<{
    totalSpending: number;
    totalProfit: number;
    favoriteProducts: Array<{ name: string; count: number; spend: number }>;
    topBrands: Array<{ brand: string; spend: number }>;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch(`/api/customers/${customerId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setCustomer(d.customer);
        setSales(d.sales ?? []);
        setAnalytics(d.analytics ?? null);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [customerId]);

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!customer) return <div className="p-6 text-sm">Customer not found.</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/customers"><Button variant="outline" size="sm"><ArrowLeft className="h-4 w-4" /> Back</Button></Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">{customer.name}</h1>
            <p className="text-xs text-[#6E6A63]">{customer.code} · {customer.customer_type.toUpperCase()} · {customer.phone ?? customer.email}</p>
          </div>
        </div>
        <Link href="/payments"><Button variant="gold" size="sm">Collect Credit Payment</Button></Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Lifetime Spending</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(analytics?.totalSpending ?? 0)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Customer Profitability</div><div className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatLKR(analytics?.totalProfit ?? 0)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Outstanding Credit</div><div className="mt-1 text-xl font-semibold tabular-nums text-amber-700">{formatLKR(customer.outstanding_balance)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-[#6E6A63]">Loyalty / Store Credit</div><div className="mt-1 text-xl font-semibold tabular-nums">{customer.loyalty_points} pts · {formatLKR(customer.store_credit)}</div></CardContent></Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Favorite Products & Brands</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <div className="mb-2 text-xs font-semibold uppercase text-[#6E6A63]">Top Products</div>
              {(analytics?.favoriteProducts ?? []).length === 0 ? <p className="text-xs text-[#8A847B]">No purchase history yet.</p> : (
                <div className="space-y-1.5">
                  {analytics!.favoriteProducts.map((p) => (
                    <div key={p.name} className="flex justify-between"><span>{p.name} ({p.count}×)</span><span className="tabular-nums font-medium">{formatLKR(p.spend)}</span></div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase text-[#6E6A63]">Most Purchased Brands</div>
              <div className="flex flex-wrap gap-2">
                {(analytics?.topBrands ?? []).map((b) => (
                  <Badge key={b.brand} tone="gold">{b.brand}: {formatLKR(b.spend)}</Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Purchase History</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {sales.length === 0 ? <p className="text-xs text-[#8A847B]">No sales yet.</p> : sales.map((s) => (
              <Link key={String(s.id)} href={`/sales/${s.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3 hover:bg-[#FAF9F6]">
                <div>
                  <div className="font-medium">{String(s.invoice_number)}</div>
                  <div className="text-xs text-[#6E6A63]">{formatColomboDateTime(String(s.sale_date))}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-semibold">{formatLKR(Number(s.total_amount))}</div>
                  <Badge tone={s.status === "completed" ? "success" : "warning"}>{String(s.status)}</Badge>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
