"use client";

import * as React from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Skeleton } from "@/components/ui/primitives";
import { formatLKR, formatML, getColomboTodayDateString, profitMarginPercent } from "@/lib/format";
import type { PaymentMethodAnalysisResult } from "@/lib/domain/payment-analysis";

type ReportTab = "financial" | "payments" | "sales" | "profit" | "inventory" | "purchases";

export default function ReportsClient() {
  const todayStr = React.useMemo(() => getColomboTodayDateString(), []);
  const [tab, setTab] = React.useState<ReportTab>("financial");
  const [from, setFrom] = React.useState(() => `${todayStr.slice(0, 7)}-01`);
  const [to, setTo] = React.useState(() => todayStr);
  const [data, setData] = React.useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports?from=${from}&to=${to}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to generate reports");
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Report error");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  React.useEffect(() => {
    load();
  }, [load]);

  const getExportTable = (): { title: string; headers: string[]; rows: (string | number)[][] } => {
    if (!data) return { title: "Report", headers: [], rows: [] };
    if (tab === "payments") {
      const pm = data.paymentMethodAnalysis as PaymentMethodAnalysisResult | undefined;
      const list = pm?.rows ?? [];
      return {
        title: "Payment Method LKR Analysis",
        headers: [
          "Payment Method",
          "Category",
          "POS Sales (LKR)",
          "POS Txns",
          "Credit In (LKR)",
          "Total Inflow (LKR)",
          "Share %",
          "Suppliers Paid (LKR)",
          "Expenses Paid (LKR)",
          "Net LKR",
        ],
        rows: list.map((r) => [
          r.methodName,
          r.category,
          r.posSalesLkr,
          r.posTxCount,
          r.creditCollectionsLkr,
          r.totalInflowLkr,
          r.inflowSharePercent,
          r.supplierPaidLkr,
          r.expensesPaidLkr,
          r.netLkr,
        ]),
      };
    }
    if (tab === "sales" || tab === "profit") {
      const list = (data.salesByProduct as Array<Record<string, unknown>>) ?? [];
      return {
        title: "Sales & Profit by Product",
        headers: ["Product", "Qty", "ML Sold", "Revenue (LKR)", "COGS (LKR)", "Profit (LKR)", "Margin %"],
        rows: list.map((r) => [
          String(r.name),
          Number(r.qty),
          Number(r.ml),
          Number(r.revenue),
          Number(r.cost),
          Number(r.profit),
          profitMarginPercent(Number(r.revenue), Number(r.cost)),
        ]),
      };
    }
    if (tab === "inventory") {
      const list = (data.inventoryRows as Array<Record<string, unknown>>) ?? [];
      return {
        title: "Volume Inventory Valuation Report",
        headers: ["Product", "Sealed Bottles", "Open ML", "Cost / ML (LKR)", "Unit Qty"],
        rows: list.map((r) => [
          String(r.productName),
          Number(r.sealedBottles),
          Number(r.openBottleMl),
          Number(r.avgCostPerMl),
          Number(r.unitQty),
        ]),
      };
    }
    if (tab === "purchases") {
      const list = (data.purchases as Array<Record<string, unknown>>) ?? [];
      return {
        title: "Purchases Report",
        headers: ["Purchase #", "Date", "Supplier", "Total (LKR)", "Paid (LKR)", "Outstanding (LKR)"],
        rows: list.map((r) => {
          const s = Array.isArray(r.suppliers) ? r.suppliers[0] : r.suppliers;
          return [
            String(r.purchase_number),
            String(r.purchase_date),
            String((s as { name?: string } | null)?.name ?? "—"),
            Number(r.total_amount),
            Number(r.paid_amount),
            Number(r.outstanding_amount),
          ];
        }),
      };
    }
    const fin = (data.financialSummary as Record<string, number>) ?? {};
    return {
      title: "Financial P&L Summary",
      headers: ["Metric", "Amount (LKR)"],
      rows: [
        ["Revenue", fin.revenue ?? 0],
        ["COGS", fin.cogs ?? 0],
        ["Gross Profit", fin.grossProfit ?? 0],
        ["Operating Expenses", fin.totalExpenses ?? 0],
        ["Net Profit", fin.netProfit ?? 0],
        ["Supplier Outstanding", fin.supplierOutstanding ?? 0],
        ["Customer Outstanding", fin.customerOutstanding ?? 0],
      ],
    };
  };

  const exportCsv = () => {
    const { title, headers, rows } = getExportTable();
    const csv = [headers.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/\s+/g, "-")}-${from}-${to}.csv`;
    a.click();
  };

  const exportExcel = () => {
    const { title, headers, rows } = getExportTable();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `${title.toLowerCase().replace(/\s+/g, "-")}-${from}-${to}.xlsx`);
  };

  const exportPdf = () => {
    const { title, headers, rows } = getExportTable();
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`Fragrance Asia — ${title}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Period: ${from} to ${to}`, 14, 22);
    autoTable(doc, { startY: 28, head: [headers], body: rows });
    doc.save(`${title.toLowerCase().replace(/\s+/g, "-")}-${from}-${to}.pdf`);
  };

  const fin = (data?.financialSummary as Record<string, number> | undefined) ?? {};
  const val = (data?.valuation as Record<string, number> | undefined) ?? {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Reports & Business Analytics
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Exportable Sales, Profit, Volume Inventory, Purchase, and Financial P&L statements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" className="w-36" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" className="w-36" value={to} onChange={(e) => setTo(e.target.value)} />
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportExcel}>
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </Button>
          <Button variant="primary" size="sm" onClick={exportPdf}>
            <FileText className="h-3.5 w-3.5" /> PDF
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["financial", "Financial P&L"],
            ["payments", "Payment Methods (LKR)"],
            ["sales", "Sales Reports"],
            ["profit", "Profit & Margin"],
            ["inventory", "Inventory & Valuation"],
            ["purchases", "Purchases & Payables"],
          ] as [ReportTab, string][]
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "gold" : "outline"}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <Card>
          <CardHeader><CardTitle className="capitalize">{tab} Report ({from} → {to})</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {tab === "financial" && (
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Revenue</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(fin.revenue)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">COGS</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(fin.cogs)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Gross Profit</div><div className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatLKR(fin.grossProfit)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Operating Expenses</div><div className="mt-1 text-xl font-semibold tabular-nums text-amber-700">{formatLKR(fin.totalExpenses)}</div></div>
                <div className="rounded-xl border border-[#EAD9B5] bg-[#FBF6EB] p-4"><div className="text-xs font-medium text-[#8F6D2B]">Net Profit</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(fin.netProfit)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Total Inventory Value</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(val.totalInventoryValue)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Supplier Outstanding</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(fin.supplierOutstanding)}</div></div>
                <div className="rounded-xl border border-[#E7E4DC] p-4"><div className="text-xs text-[#6E6A63]">Customer Receivables</div><div className="mt-1 text-xl font-semibold tabular-nums">{formatLKR(fin.customerOutstanding)}</div></div>
              </div>
            )}

            {tab === "payments" && (() => {
              const pm = data?.paymentMethodAnalysis as PaymentMethodAnalysisResult | undefined;
              const rows = pm?.rows ?? [];
              const summary = pm?.summary;
              return (
                <div className="space-y-5">
                  {summary && (
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-[#E7E4DC] p-3.5"><div className="text-xs text-[#6E6A63]">POS Sales Inflow</div><div className="mt-1 text-lg font-semibold tabular-nums">{formatLKR(summary.totalPosSalesLkr)}</div></div>
                      <div className="rounded-xl border border-[#E7E4DC] p-3.5"><div className="text-xs text-[#6E6A63]">Credit Settlements</div><div className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">{formatLKR(summary.totalCreditCollectionsLkr)}</div></div>
                      <div className="rounded-xl border border-[#E7E4DC] p-3.5"><div className="text-xs text-[#6E6A63]">Total Outflows</div><div className="mt-1 text-lg font-semibold tabular-nums text-amber-700">{formatLKR(summary.totalOutflowLkr)}</div></div>
                      <div className="rounded-xl border border-[#EAD9B5] bg-[#FBF6EB] p-3.5"><div className="text-xs font-medium text-[#8F6D2B]">Net LKR Position</div><div className="mt-1 text-lg font-semibold tabular-nums">{formatLKR(summary.netCashflowLkr)}</div></div>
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
                        {rows.map((r) => (
                          <tr key={r.methodId}>
                            <td className="py-2.5 pr-4 font-medium">{r.methodName}</td>
                            <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.posSalesLkr)} ({r.posTxCount})</td>
                            <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.creditCollectionsLkr)}</td>
                            <td className="py-2.5 pr-4 tabular-nums font-medium text-emerald-700">{formatLKR(r.totalInflowLkr)}</td>
                            <td className="py-2.5 pr-4"><Badge tone={r.inflowSharePercent > 0 ? "gold" : "neutral"}>{r.inflowSharePercent}%</Badge></td>
                            <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.supplierPaidLkr)}</td>
                            <td className="py-2.5 pr-4 tabular-nums">{formatLKR(r.expensesPaidLkr)}</td>
                            <td className="py-2.5 tabular-nums font-semibold">{formatLKR(r.netLkr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {(tab === "sales" || tab === "profit") && (
              <div className="space-y-6">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                      <tr>
                        <th className="py-2 pr-4">Product</th>
                        <th className="py-2 pr-4">Qty</th>
                        <th className="py-2 pr-4">ML Sold</th>
                        <th className="py-2 pr-4">Revenue</th>
                        <th className="py-2 pr-4">COGS</th>
                        <th className="py-2 pr-4">Gross Profit</th>
                        <th className="py-2">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EFE9]">
                      {((data?.salesByProduct as Array<Record<string, unknown>>) ?? []).map((r) => (
                        <tr key={String(r.name)}>
                          <td className="py-2.5 pr-4 font-medium">{String(r.name)}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{Number(r.qty)}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{formatML(Number(r.ml))}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(r.revenue))}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(r.cost))}</td>
                          <td className="py-2.5 pr-4 tabular-nums text-emerald-700 font-medium">{formatLKR(Number(r.profit))}</td>
                          <td className="py-2.5 tabular-nums">{profitMarginPercent(Number(r.revenue), Number(r.cost))}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase text-[#6E6A63]">By Decant Size</h4>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {((data?.salesByDecantSize as Array<Record<string, unknown>>) ?? []).map((d) => (
                      <div key={String(d.size)} className="rounded-lg border border-[#E7E4DC] p-3 text-xs">
                        <div className="font-semibold text-sm">{String(d.size)}</div>
                        <div className="text-[#6E6A63]">Sold: {Number(d.qty)} · Rev: {formatLKR(Number(d.revenue))}</div>
                        <div className="text-emerald-700 font-medium">Profit: {formatLKR(Number(d.profit))}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "inventory" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                    <tr>
                      <th className="py-2 pr-4">Product</th>
                      <th className="py-2 pr-4">Sealed Bottles</th>
                      <th className="py-2 pr-4">Open Bottle ML</th>
                      <th className="py-2 pr-4">Avg Cost / ML</th>
                      <th className="py-2">Prepared Decants</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFE9]">
                    {((data?.inventoryRows as Array<Record<string, unknown>>) ?? []).map((r) => (
                      <tr key={String(r.productId)}>
                        <td className="py-2.5 pr-4 font-medium">{String(r.productName)}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{Number(r.sealedBottles)}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{formatML(Number(r.openBottleMl))}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(r.avgCostPerMl))}</td>
                        <td className="py-2.5 text-xs text-[#6E6A63]">
                          {((r.preparedDecants as Array<Record<string, unknown>>) ?? [])
                            .map((dc) => `${dc.decantSizeMl}ml×${dc.availableQty}`)
                            .join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "purchases" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                    <tr>
                      <th className="py-2 pr-4">Purchase #</th>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Supplier</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">Paid</th>
                      <th className="py-2">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFE9]">
                    {((data?.purchases as Array<Record<string, unknown>>) ?? []).map((p) => {
                      const s = Array.isArray(p.suppliers) ? p.suppliers[0] : p.suppliers;
                      return (
                        <tr key={String(p.id)}>
                          <td className="py-2.5 pr-4 font-medium">{String(p.purchase_number)}</td>
                          <td className="py-2.5 pr-4">{String(p.purchase_date)}</td>
                          <td className="py-2.5 pr-4">{String((s as { name?: string } | null)?.name ?? "—")}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(p.total_amount))}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{formatLKR(Number(p.paid_amount))}</td>
                          <td className="py-2.5 tabular-nums text-amber-700">{formatLKR(Number(p.outstanding_amount))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
