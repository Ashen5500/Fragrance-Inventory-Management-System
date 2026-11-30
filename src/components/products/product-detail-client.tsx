"use client";

import * as React from "react";
import { toast } from "sonner";
import ProductForm from "@/components/products/product-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { formatColomboDateTime, formatLKR, formatML } from "@/lib/format";
import type { ProductWithStock } from "@/types/database";

export default function ProductDetailClient({ productId }: { productId: string }) {
  const [product, setProduct] = React.useState<ProductWithStock | null>(null);
  const [movements, setMovements] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch(`/api/products/${productId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        const bal = Array.isArray(d.product.inventory_balances)
          ? d.product.inventory_balances[0]
          : d.product.inventory_balances;
        setProduct({
          ...d.product,
          balance: bal ?? null,
          decants: d.product.decant_products ?? [],
        });
        setMovements(d.movements ?? []);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [productId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!product) {
    return <div className="p-6 text-sm text-[#6E6A63]">Product not found.</div>;
  }

  const sealed = product.balance?.sealed_bottles ?? 0;
  const open = product.balance?.open_bottles ?? 0;
  const openMl = product.balance?.open_bottle_ml ?? 0;
  const totalBottleMl = sealed * product.bottle_size_ml + openMl;
  const preparedDecantMl = (product.decants ?? []).reduce(
    (sum, d) => sum + d.available_qty * d.decant_size_ml,
    0
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-[#6E6A63]">Sealed Bottles</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{sealed}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-[#6E6A63]">Open Bottles / Remaining ML</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {open} <span className="text-sm font-normal text-[#8F6D2B]">({formatML(openMl)})</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-[#6E6A63]">Total Liquid (Bottles + Decants)</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {formatML(totalBottleMl + preparedDecantMl)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-[#6E6A63]">Weighted Avg Cost / ML</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {formatLKR(product.balance?.avg_cost_per_ml ?? 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      <ProductForm mode="edit" initialProduct={product} />

      <Card>
        <CardHeader>
          <CardTitle>Recent Stock Movements</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-xs text-[#8A847B]">No movements recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7E4DC] text-[#6E6A63]">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Qty Δ</th>
                    <th className="py-2 pr-4">ML Δ</th>
                    <th className="py-2 pr-4">Total Cost</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFE9]">
                  {movements.map((m) => (
                    <tr key={String(m.id)}>
                      <td className="py-2 pr-4 text-[#6E6A63]">
                        {formatColomboDateTime(String(m.created_at))}
                      </td>
                      <td className="py-2 pr-4">
                        <Badge tone="neutral">{String(m.movement_type)}</Badge>
                      </td>
                      <td className="py-2 pr-4 tabular-nums">{String(m.qty_delta)}</td>
                      <td className="py-2 pr-4 tabular-nums">{String(m.ml_delta)} ml</td>
                      <td className="py-2 pr-4 tabular-nums">{formatLKR(Number(m.total_cost))}</td>
                      <td className="py-2 text-[#6E6A63]">{String(m.notes ?? "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
