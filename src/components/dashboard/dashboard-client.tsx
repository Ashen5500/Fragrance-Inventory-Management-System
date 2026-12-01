"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Droplets,
  Package,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { formatColomboDate, formatColomboDateTime, formatLKR, formatML } from "@/lib/format";

const CHART_COLORS = ["#B89246", "#141413", "#6E6A63", "#D4B678", "#3E3C38", "#8F6D2B"];

export default function DashboardClient() {
  const [data, setData] = React.useState<{
    canViewProfit: boolean;
    kpis: Record<string, number>;
    charts: {
      dailySalesTrend: Array<Record<string, unknown>>;
      monthlyFinancials: Array<Record<string, unknown>>;
      salesByCategory: Array<{ name: string; value: number }>;
      salesByBrand: Array<{ name: string; value: number }>;
      salesByPaymentMethod: Array<{ name: string; value: number }>;
      bestSellingProducts: Array<{ name: string; qty: number; revenue: number }>;
      bestSellingDecants: Array<{ label: string; qty: number; revenue: number }>;
      inventoryValueByBrand: Array<{ name: string; value: number }>;
      stockMovementAnalysis: Array<{ type: string; count: number; totalMl: number }>;
    };
    tables: {
      recentSales: Array<Record<string, unknown>>;
      lowStockItems: Array<{
        id: string;
        name: string;
        sku: string;
        sealedBottles: number;
        totalMl: number;
        alertType: string;
      }>;
      recentPurchases: Array<Record<string, unknown>>;
      outstandingSuppliers: Array<{ id: string; name: string; code: string; current_balance: number }>;
      bestSellingProducts: Array<{ name: string; qty: number; revenue: number }>;
    };
    alerts: {
      lowStockItems: Array<Record<string, unknown>>;
      lowPackagingAlerts: string[];
      pendingAdjustmentsCount: number;
      pendingSupplierPayments: number;
      outstandingCustomerPayments: number;
    };
  } | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setData(d);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!data) return null;
  const { kpis, charts, tables, alerts, canViewProfit } = data;

  const kpiCards = [
    { label: "Today's Sales", value: formatLKR(kpis.todaySales), icon: TrendingUp },
    ...(canViewProfit
      ? [{ label: "Today's Gross Profit", value: formatLKR(kpis.todayProfit), icon: Wallet }]
      : []),
    { label: "Monthly Sales", value: formatLKR(kpis.monthSales), icon: TrendingUp },
    ...(canViewProfit
      ? [{ label: "Monthly Gross Profit", value: formatLKR(kpis.monthProfit), icon: Wallet }]
      : []),
    { label: "Total Inventory Value", value: formatLKR(kpis.totalInventoryValue), icon: Package },
    { label: "Total Bottles & Units", value: String(kpis.totalInventoryQty ?? 0), icon: Package },
    { label: "Total Inventory Volume", value: formatML(kpis.totalInventoryMl), icon: Droplets },
    { label: "Low Stock Products", value: String(kpis.lowStockCount ?? 0), icon: AlertTriangle },
    { label: "Pending Supplier Pay", value: formatLKR(kpis.pendingSupplierPayments), icon: Wallet },
    { label: "Customer Receivables", value: formatLKR(kpis.outstandingCustomerPayments), icon: Wallet },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Executive Dashboard
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Live retail, decanting, volume inventory, and financial intelligence.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/pos"
            className="rounded-xl bg-[#141413] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-all duration-150 hover:bg-[#2A2927] active:scale-[0.98]"
          >
            New POS Sale
          </Link>
          <Link
            href="/decants/production"
            className="rounded-xl bg-gradient-to-b from-[#C49E52] to-[#B08A3E] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-all duration-150 hover:from-[#B89246] hover:to-[#9B7732] active:scale-[0.98]"
          >
            Prepare Decants
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((k, idx) => {
          const Icon = k.icon;
          return (
            <Card
              key={k.label}
              className="luxury-card-hover animate-fade-in-up"
              style={{ animationDelay: `${idx * 40}ms` }}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6E6A63]">
                  <span className="truncate font-medium">{k.label}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#EAD9B5] bg-[#FBF6EB] text-[#B89246]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-2 text-lg font-semibold tracking-tight tabular-nums text-[#141413]">
                  {k.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Automated Alerts Banner */}
      {(alerts.lowStockItems.length > 0 ||
        alerts.lowPackagingAlerts.length > 0 ||
        alerts.pendingAdjustmentsCount > 0) && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="flex flex-wrap items-center gap-4 p-4 text-xs text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            {alerts.lowStockItems.length > 0 && (
              <span>
                <strong>{alerts.lowStockItems.length}</strong> products at low/out-of-stock ML
              </span>
            )}
            {alerts.lowPackagingAlerts.length > 0 && (
              <span>
                Low packaging: {alerts.lowPackagingAlerts.slice(0, 3).join(", ")}
              </span>
            )}
            {alerts.pendingAdjustmentsCount > 0 && (
              <Link href="/inventory/adjustments" className="underline font-medium">
                {alerts.pendingAdjustmentsCount} stock adjustment(s) awaiting approval
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {/* Charts Row 1 */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Daily Sales Trend</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.dailySalesTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" stroke="#B89246" fill="#FBF6EB" strokeWidth={2} />
                {canViewProfit && <Area type="monotone" dataKey="profit" stroke="#141413" fill="#E7E4DC" strokeWidth={1.5} />}
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Monthly Revenue & Gross Profit</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyFinancials}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="revenue" name="Revenue" fill="#141413" radius={[4, 4, 0, 0]} />
                {canViewProfit && <Bar dataKey="profit" name="Profit" fill="#B89246" radius={[4, 4, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Sales by Category</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.salesByCategory} dataKey="value" nameKey="name" outerRadius={75} label>
                  {charts.salesByCategory.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sales by Brand</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.salesByBrand} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="name" type="category" width={75} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#B89246" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sales by Payment Method</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.salesByPaymentMethod} dataKey="value" nameKey="name" innerRadius={40} outerRadius={75}>
                  {charts.salesByPaymentMethod.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 3 */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Inventory Value by Brand</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.inventoryValueByBrand}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#141413" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Best-Selling Decants</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.bestSellingDecants}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis dataKey="label" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="qty" fill="#B89246" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Stock Movement Analysis (ML)</CardTitle></CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.stockMovementAnalysis}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" />
                <XAxis dataKey="type" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="totalMl" fill="#6E6A63" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Operational Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent Sales</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {tables.recentSales.length === 0 ? <p className="text-[#8A847B]">No sales recorded yet.</p> : tables.recentSales.map((s) => {
              const c = Array.isArray(s.customers) ? s.customers[0] : s.customers;
              return (
                <Link key={String(s.id)} href={`/sales/${s.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5 hover:bg-[#FAF9F6]">
                  <div>
                    <div className="font-medium text-sm">{String(s.invoice_number)}</div>
                    <div className="text-[#6E6A63]">{String((c as { name?: string } | null)?.name ?? "Walk-in")} · {formatColomboDateTime(String(s.sale_date))}</div>
                  </div>
                  <div className="font-semibold tabular-nums text-sm">{formatLKR(Number(s.total_amount))}</div>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Low Stock & Low ML Items</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {tables.lowStockItems.length === 0 ? <p className="text-[#8A847B]">All stock levels healthy.</p> : tables.lowStockItems.map((item) => (
              <Link key={item.id} href={`/products/${item.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5 hover:bg-[#FAF9F6]">
                <div>
                  <div className="font-medium text-sm">{item.name}</div>
                  <div className="text-[#6E6A63]">{item.sku} · {item.sealedBottles} btl / {formatML(item.totalMl)}</div>
                </div>
                <Badge tone={item.alertType === "Out of Stock" ? "danger" : "warning"}>{item.alertType}</Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent Purchases</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {tables.recentPurchases.length === 0 ? <p className="text-[#8A847B]">No purchases recorded yet.</p> : tables.recentPurchases.map((p) => {
              const sup = Array.isArray(p.suppliers) ? p.suppliers[0] : p.suppliers;
              return (
                <Link key={String(p.id)} href={`/purchases/${p.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5 hover:bg-[#FAF9F6]">
                  <div>
                    <div className="font-medium text-sm">{String(p.purchase_number)}</div>
                    <div className="text-[#6E6A63]">{String((sup as { name?: string } | null)?.name ?? "—")} · {formatColomboDate(String(p.purchase_date))}</div>
                  </div>
                  <div className="font-semibold tabular-nums text-sm">{formatLKR(Number(p.total_amount))}</div>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Outstanding Supplier Balances & Best Sellers</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            {tables.outstandingSuppliers.map((sup) => (
              <Link key={sup.id} href={`/suppliers/${sup.id}`} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5 hover:bg-[#FAF9F6]">
                <span className="font-medium text-sm">{sup.name} ({sup.code})</span>
                <span className="font-semibold tabular-nums text-amber-700">{formatLKR(sup.current_balance)}</span>
              </Link>
            ))}
            {tables.bestSellingProducts.length > 0 && (
              <div className="border-t border-[#F1EFE9] pt-2">
                <div className="mb-1.5 font-semibold uppercase text-[#6E6A63]">Best-Selling Products</div>
                {tables.bestSellingProducts.slice(0, 4).map((bp) => (
                  <div key={bp.name} className="flex justify-between py-1">
                    <span>{bp.name} ({bp.qty}×)</span>
                    <span className="font-medium tabular-nums">{formatLKR(bp.revenue)}</span>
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
