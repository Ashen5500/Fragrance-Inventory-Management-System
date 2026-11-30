"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, Droplets, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatLKR, formatML } from "@/lib/format";

interface InvRow {
  id: string;
  sku: string;
  name: string;
  brand_name: string;
  bottle_size_ml: number;
  product_type: string;
  unit_of_measure: string;
  reorder_level: number;
  sealed_bottles: number;
  open_bottles: number;
  open_bottle_ml: number;
  prepared_decant_ml: number;
  total_liquid_ml: number;
  avg_cost_per_ml: number;
  unit_qty: number;
  liquid_value: number;
}

export default function InventoryClient() {
  const [rows, setRows] = React.useState<InvRow[]>([]);
  const [packaging, setPackaging] = React.useState<Array<Record<string, unknown>>>([]);
  const [valuation, setValuation] = React.useState<Record<string, number> | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/inventory")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        const mapped: InvRow[] = (d.products ?? []).map((p: Record<string, unknown>) => {
          const bal = Array.isArray(p.inventory_balances)
            ? p.inventory_balances[0]
            : p.inventory_balances;
          const decants = (p.decant_products as Array<Record<string, unknown>> | undefined) ?? [];
          const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands;
          const sealed = Number(bal?.sealed_bottles ?? 0);
          const open = Number(bal?.open_bottles ?? 0);
          const openMl = Number(bal?.open_bottle_ml ?? 0);
          const bottleSize = Number(p.bottle_size_ml ?? 0);
          const decantMl = decants.reduce(
            (s, dc) => s + Number(dc.available_qty ?? 0) * Number(dc.decant_size_ml ?? 0),
            0
          );
          const totalMl = sealed * bottleSize + openMl + decantMl;
          const avgMl = Number(bal?.avg_cost_per_ml ?? 0);
          const unitQty = Number(bal?.unit_qty ?? 0);
          const avgUnit = Number(bal?.avg_unit_cost ?? 0);
          const isUnit = p.product_type === "accessory" || p.product_type === "unit_based";
          return {
            id: String(p.id),
            sku: String(p.sku),
            name: String(p.name),
            brand_name: String((brand as { name?: string } | null)?.name ?? "—"),
            bottle_size_ml: bottleSize,
            product_type: String(p.product_type),
            unit_of_measure: String(p.unit_of_measure ?? "ml"),
            reorder_level: Number(p.reorder_level ?? 0),
            sealed_bottles: sealed,
            open_bottles: open,
            open_bottle_ml: openMl,
            prepared_decant_ml: decantMl,
            total_liquid_ml: totalMl,
            avg_cost_per_ml: avgMl,
            unit_qty: unitQty,
            liquid_value: isUnit ? unitQty * avgUnit : totalMl * avgMl,
          };
        });
        setRows(mapped);
        setPackaging(d.packaging ?? []);
        setValuation(d.valuation ?? null);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  const columns: ColumnDef<InvRow>[] = [
    {
      key: "name",
      header: "Perfume / Item",
      sortValue: (r) => r.name,
      render: (r) => (
        <Link href={`/products/${r.id}`} className="hover:text-[#B89246]">
          <div className="font-medium">{r.name}</div>
          <div className="text-xs text-[#6E6A63]">
            {r.sku} · {r.brand_name}
          </div>
        </Link>
      ),
    },
    {
      key: "sealed",
      header: "Sealed Bottles",
      sortValue: (r) => r.sealed_bottles,
      render: (r) =>
        r.product_type === "accessory" || r.product_type === "unit_based" ? (
          <span className="tabular-nums">{r.unit_qty} {r.unit_of_measure}</span>
        ) : (
          <div className="flex items-center gap-1.5 tabular-nums">
            <span>{r.sealed_bottles}</span>
            {r.sealed_bottles <= r.reorder_level && <Badge tone="warning">Low</Badge>}
          </div>
        ),
    },
    {
      key: "open",
      header: "Open Bottles",
      sortValue: (r) => r.open_bottle_ml,
      render: (r) => (
        <span className="tabular-nums text-[#8F6D2B]">
          {r.open_bottles} ({formatML(r.open_bottle_ml)})
        </span>
      ),
    },
    {
      key: "decant_ml",
      header: "Prepared Decants",
      sortValue: (r) => r.prepared_decant_ml,
      render: (r) => <span className="tabular-nums">{formatML(r.prepared_decant_ml)}</span>,
    },
    {
      key: "total_ml",
      header: "Total Liquid ML",
      sortValue: (r) => r.total_liquid_ml,
      render: (r) => <span className="font-semibold tabular-nums">{formatML(r.total_liquid_ml)}</span>,
    },
    {
      key: "avg_ml",
      header: "Cost / ML",
      sortValue: (r) => r.avg_cost_per_ml,
      render: (r) => <span className="tabular-nums">{formatLKR(r.avg_cost_per_ml)}</span>,
    },
    {
      key: "value",
      header: "Valuation",
      sortValue: (r) => r.liquid_value,
      render: (r) => <span className="font-medium tabular-nums">{formatLKR(r.liquid_value)}</span>,
    },
  ];

  const lowPackaging = packaging.filter(
    (pk) => Number(pk.qtyOnHand ?? 0) <= Number(pk.reorder_level ?? 0)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Volume-Based Inventory
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Live breakdown of sealed bottles, open bottle ML, prepared decants, and weighted average valuation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/decants/production">
            <Button variant="gold" size="sm">
              <Droplets className="h-3.5 w-3.5" /> Prepare Decants
            </Button>
          </Link>
          <Link href="/inventory/movements">
            <Button variant="outline" size="sm">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Movement Ledger
            </Button>
          </Link>
          <Link href="/inventory/adjustments">
            <Button variant="outline" size="sm">
              <SlidersHorizontal className="h-3.5 w-3.5" /> Stock Adjustments
            </Button>
          </Link>
        </div>
      </div>

      {valuation && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-[#6E6A63]">Total Liquid Volume</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">
                {formatML(valuation.totalLiquidMl)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-[#6E6A63]">Sealed Bottle Value</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">
                {formatLKR(valuation.sealedBottleValue)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-[#6E6A63]">Open Bottle Liquid Value</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">
                {formatLKR(valuation.openBottleValue)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-[#6E6A63]">Prepared Decants Value</div>
              <div className="mt-1 text-xl font-semibold tabular-nums">
                {formatLKR(
                  (valuation.preparedDecantLiquidValue ?? 0) +
                    (valuation.preparedDecantPackagingValue ?? 0)
                )}
              </div>
            </CardContent>
          </Card>
          <Card className="border-[#EAD9B5] bg-[#FBF6EB]">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-[#8F6D2B]">Total Inventory Value</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-[#141413]">
                {formatLKR(valuation.totalInventoryValue)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {lowPackaging.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="flex items-center gap-3 p-4 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <span>
              Low decant packaging stock:{" "}
              {lowPackaging.map((p) => `${String(p.name)} (${String(p.qtyOnHand)} left)`).join(", ")}
            </span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Perfume & Item Balances</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-60 w-full" />
          ) : (
            <DataTable
              data={rows}
              columns={columns}
              searchPlaceholder="Search product, SKU, brand..."
              searchFilter={(r, q) =>
                r.name.toLowerCase().includes(q) ||
                r.sku.toLowerCase().includes(q) ||
                r.brand_name.toLowerCase().includes(q)
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
