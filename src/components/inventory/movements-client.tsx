"use client";

import * as React from "react";
import { toast } from "sonner";
import { Badge, Card, CardContent, Select, Skeleton } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatColomboDateTime, formatLKR, formatML } from "@/lib/format";

interface MovementRow {
  id: string;
  created_at: string;
  movement_type: string;
  qty_delta: number;
  ml_delta: number;
  previous_ml: number;
  new_ml: number;
  unit_cost: number;
  total_cost: number;
  notes: string | null;
  products?: { name: string; sku: string } | null;
  users?: { full_name: string } | null;
}

export default function MovementsClient() {
  const [rows, setRows] = React.useState<MovementRow[]>([]);
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/inventory/movements?type=${encodeURIComponent(typeFilter)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load movements");
      setRows(json.movements ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Load error");
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  React.useEffect(() => {
    load();
  }, [load]);

  const columns: ColumnDef<MovementRow>[] = [
    {
      key: "date",
      header: "Timestamp",
      sortValue: (r) => r.created_at,
      render: (r) => (
        <span className="text-xs text-[#6E6A63]">{formatColomboDateTime(r.created_at)}</span>
      ),
    },
    {
      key: "product",
      header: "Product",
      sortValue: (r) => r.products?.name ?? "",
      render: (r) => (
        <div>
          <div className="font-medium">{r.products?.name ?? "—"}</div>
          <div className="text-xs text-[#6E6A63]">{r.products?.sku}</div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Movement Type",
      render: (r) => (
        <Badge tone={r.ml_delta >= 0 ? "success" : "gold"}>
          {r.movement_type.replaceAll("_", " ")}
        </Badge>
      ),
    },
    {
      key: "delta",
      header: "ML / Qty Change",
      sortValue: (r) => r.ml_delta,
      render: (r) => (
        <div className="tabular-nums">
          <div className={r.ml_delta >= 0 ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
            {r.ml_delta >= 0 ? "+" : ""}
            {formatML(r.ml_delta)}
          </div>
          {r.qty_delta !== 0 && (
            <div className="text-xs text-[#6E6A63]">
              Qty: {r.qty_delta >= 0 ? "+" : ""}{r.qty_delta}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "balance",
      header: "Prev → New ML",
      render: (r) => (
        <span className="text-xs tabular-nums text-[#6E6A63]">
          {formatML(r.previous_ml)} → {formatML(r.new_ml)}
        </span>
      ),
    },
    {
      key: "cost",
      header: "Total Cost",
      sortValue: (r) => r.total_cost,
      render: (r) => <span className="tabular-nums">{formatLKR(r.total_cost)}</span>,
    },
    {
      key: "user",
      header: "User / Notes",
      render: (r) => (
        <div className="text-xs">
          <div className="font-medium">{r.users?.full_name ?? "System"}</div>
          <div className="text-[#6E6A63]">{r.notes ?? "—"}</div>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-[#141413]">
          Stock Movement Ledger
        </h1>
        <p className="text-xs text-[#6E6A63]">
          Immutable audit trail of every purchase, sale, decant production, adjustment, and return.
        </p>
      </div>

      <Card>
        <CardContent className="p-5">
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <DataTable
              data={rows}
              columns={columns}
              searchPlaceholder="Search product or notes..."
              searchFilter={(r, q) =>
                (r.products?.name ?? "").toLowerCase().includes(q) ||
                (r.notes ?? "").toLowerCase().includes(q)
              }
              toolbarExtras={
                <Select
                  className="w-48"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                >
                  <option value="all">All Movement Types</option>
                  <option value="purchase">Purchase</option>
                  <option value="full_bottle_sale">Full Bottle Sale</option>
                  <option value="decant_sale">Decant / Custom ML Sale</option>
                  <option value="decant_production">Decant Production</option>
                  <option value="customer_return">Customer Return</option>
                  <option value="damage">Damage</option>
                  <option value="leakage">Leakage</option>
                  <option value="stock_adjustment">Stock Adjustment</option>
                </Select>
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
