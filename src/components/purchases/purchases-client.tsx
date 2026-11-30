"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatColomboDate, formatLKR } from "@/lib/format";

interface PurchaseRow {
  id: string;
  purchase_number: string;
  invoice_number: string | null;
  purchase_date: string;
  status: string;
  total_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  suppliers?: { name: string; code: string } | null;
}

export default function PurchasesClient() {
  const [purchases, setPurchases] = React.useState<PurchaseRow[]>([]);
  const [purchaseOrders, setPurchaseOrders] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/purchases")
      .then((r) => r.json())
      .then((d) => {
        setPurchases(d.purchases ?? []);
        setPurchaseOrders(d.purchaseOrders ?? []);
      })
      .catch(() => toast.error("Failed to load purchases"))
      .finally(() => setLoading(false));
  }, []);

  const columns: ColumnDef<PurchaseRow>[] = [
    {
      key: "number",
      header: "Purchase #",
      sortValue: (p) => p.purchase_date,
      render: (p) => (
        <Link href={`/purchases/${p.id}`} className="group block">
          <div className="font-medium group-hover:text-[#B89246]">{p.purchase_number}</div>
          <div className="text-xs text-[#6E6A63]">
            Inv: {p.invoice_number ?? "—"} · {formatColomboDate(p.purchase_date)}
          </div>
        </Link>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      sortValue: (p) => p.suppliers?.name ?? "",
      render: (p) => p.suppliers?.name ?? "—",
    },
    {
      key: "total",
      header: "Total Cost",
      sortValue: (p) => p.total_amount,
      render: (p) => <span className="font-medium tabular-nums">{formatLKR(p.total_amount)}</span>,
    },
    {
      key: "paid",
      header: "Paid / Due",
      render: (p) => (
        <div className="tabular-nums text-xs">
          <div className="text-emerald-700">Paid: {formatLKR(p.paid_amount)}</div>
          <div className={p.outstanding_amount > 0 ? "text-amber-700 font-medium" : "text-[#6E6A63]"}>
            Due: {formatLKR(p.outstanding_amount)}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge tone={p.status === "received" ? "success" : "warning"}>{p.status}</Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Purchases & Stock Receiving
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Receive full bottles or liquid ML with shipping/customs cost allocation and supplier balance tracking.
          </p>
        </div>
        <Link href="/purchases/create">
          <Button>
            <Plus className="h-4 w-4" /> New Purchase / Receive Stock
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader><CardTitle>Received Purchases</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <DataTable
              data={purchases}
              columns={columns}
              searchPlaceholder="Search purchase #, invoice, supplier..."
              searchFilter={(p, q) =>
                p.purchase_number.toLowerCase().includes(q) ||
                (p.invoice_number ?? "").toLowerCase().includes(q) ||
                (p.suppliers?.name ?? "").toLowerCase().includes(q)
              }
            />
          )}
        </CardContent>
      </Card>

      {purchaseOrders.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Purchase Orders</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {purchaseOrders.map((po) => {
              const sup = Array.isArray(po.suppliers) ? po.suppliers[0] : po.suppliers;
              return (
                <div key={String(po.id)} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-3">
                  <div>
                    <div className="font-medium">{String(po.po_number)}</div>
                    <div className="text-xs text-[#6E6A63]">
                      {String((sup as { name?: string } | null)?.name ?? "—")} · {formatColomboDate(String(po.order_date))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium tabular-nums">{formatLKR(Number(po.total_amount))}</span>
                    <Badge tone="gold">{String(po.status)}</Badge>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
