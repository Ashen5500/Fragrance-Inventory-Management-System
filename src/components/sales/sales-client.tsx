"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge, Card, CardContent, Select, Skeleton } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatColomboDateTime, formatLKR } from "@/lib/format";

interface SaleRow {
  id: string;
  invoice_number: string;
  sale_date: string;
  status: string;
  payment_status: string;
  total_amount: number;
  total_cost: number;
  gross_profit: number;
  customers?: { name: string; phone?: string } | null;
  users?: { full_name: string } | null;
  sale_payments?: Array<{ payment_methods?: { name: string } | null }>;
}

export default function SalesClient() {
  const [sales, setSales] = React.useState<SaleRow[]>([]);
  const [canViewProfit, setCanViewProfit] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sales?status=${encodeURIComponent(statusFilter)}`);
      const json = await res.json();
      setSales(json.sales ?? []);
      setCanViewProfit(Boolean(json.canViewProfit));
    } catch {
      toast.error("Failed to load sales");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  React.useEffect(() => {
    load();
  }, [load]);

  const columns: ColumnDef<SaleRow>[] = [
    {
      key: "invoice",
      header: "Invoice",
      sortValue: (s) => s.sale_date,
      render: (s) => (
        <Link href={`/sales/${s.id}`} className="group block">
          <div className="font-medium group-hover:text-[#B89246]">{s.invoice_number}</div>
          <div className="text-xs text-[#6E6A63]">{formatColomboDateTime(s.sale_date)}</div>
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      sortValue: (s) => s.customers?.name ?? "Walk-in",
      render: (s) => s.customers?.name ?? "Walk-in Customer",
    },
    {
      key: "methods",
      header: "Payment",
      render: (s) => (
        <div className="text-xs">
          <div>
            {(s.sale_payments ?? [])
              .map((p) => p.payment_methods?.name)
              .filter(Boolean)
              .join(", ") || "—"}
          </div>
          <Badge tone={s.payment_status === "paid" ? "success" : "warning"}>
            {s.payment_status}
          </Badge>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total",
      sortValue: (s) => s.total_amount,
      render: (s) => <span className="font-semibold tabular-nums">{formatLKR(s.total_amount)}</span>,
    },
    ...(canViewProfit
      ? [
          {
            key: "profit",
            header: "Gross Profit",
            sortValue: (s: SaleRow) => s.gross_profit,
            render: (s: SaleRow) => (
              <span className="tabular-nums text-emerald-700 font-medium">
                {formatLKR(s.gross_profit)}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "salesperson",
      header: "Staff",
      render: (s) => <span className="text-xs text-[#6E6A63]">{s.users?.full_name ?? "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <Badge
          tone={
            s.status === "completed"
              ? "success"
              : s.status === "cancelled" || s.status === "refunded"
                ? "danger"
                : "warning"
          }
        >
          {s.status.replace("_", " ")}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-[#141413]">Sales Transactions</h1>
        <p className="text-xs text-[#6E6A63]">
          Searchable invoice ledger with split payment breakdown, refunds, exchanges, and audit trail.
        </p>
      </div>

      <Card>
        <CardContent className="p-5">
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : (
            <DataTable
              data={sales}
              columns={columns}
              searchPlaceholder="Search invoice #, customer..."
              searchFilter={(s, q) =>
                s.invoice_number.toLowerCase().includes(q) ||
                (s.customers?.name ?? "walk-in").toLowerCase().includes(q)
              }
              toolbarExtras={
                <Select
                  className="w-40"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="completed">Completed</option>
                  <option value="held">Held</option>
                  <option value="refunded">Refunded</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
