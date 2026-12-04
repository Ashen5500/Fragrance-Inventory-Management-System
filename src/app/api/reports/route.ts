import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateInventoryValuation, type InventoryPoolState } from "@/lib/domain/inventory-engine";
import { aggregatePaymentMethodAnalysis } from "@/lib/domain/payment-analysis";

export async function GET(req: NextRequest) {
  const auth = await requireStaffApi("reports.profit");
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const from = req.nextUrl.searchParams.get("from") || "2000-01-01";
  const to = req.nextUrl.searchParams.get("to") || "2099-12-31";

  const [
    salesRes,
    purchasesRes,
    expensesRes,
    productsRes,
    pkgRes,
    suppliersRes,
    customersRes,
    methodsRes,
    custPayRes,
    supPayRes,
  ] = await Promise.all([
    db
      .from("sales")
      .select(
        "*, customers(name), users(full_name), sale_items(*, products(name, sku, brands(name), categories(name))), sale_payments(*, payment_methods(name, category))"
      )
      .eq("status", "completed")
      .gte("sale_date", `${from}T00:00:00+05:30`)
      .lte("sale_date", `${to}T23:59:59+05:30`)
      .order("sale_date", { ascending: false }),
    db
      .from("purchases")
      .select("*, suppliers(name)")
      .gte("purchase_date", from)
      .lte("purchase_date", to)
      .order("purchase_date", { ascending: false }),
    db
      .from("expenses")
      .select("*, expense_categories(name), payment_methods(name, category)")
      .gte("expense_date", from)
      .lte("expense_date", to)
      .order("expense_date", { ascending: false }),
    db
      .from("products")
      .select("*, brands(name), categories(name), inventory_balances(*), decant_products(*)")
      .eq("status", "active"),
    db.from("packaging_products").select("*, packaging_inventory(*)").eq("is_active", true),
    db.from("suppliers").select("id, name, code, current_balance").order("current_balance", { ascending: false }),
    db.from("customers").select("id, name, code, outstanding_balance").order("outstanding_balance", { ascending: false }),
    db.from("payment_methods").select("id, name, category").order("sort_order"),
    db
      .from("customer_payments")
      .select("payment_method_id, amount, payment_methods(name, category)")
      .gte("payment_date", from)
      .lte("payment_date", to),
    db
      .from("supplier_payments")
      .select("payment_method_id, amount, payment_methods(name, category)")
      .gte("payment_date", from)
      .lte("payment_date", to),
  ]);

  const sales = salesRes.data ?? [];
  const purchases = purchasesRes.data ?? [];
  const expenses = expensesRes.data ?? [];

  const revenue = sales.reduce((s, x) => s + Number(x.total_amount ?? 0), 0);
  const cogs = sales.reduce((s, x) => s + Number(x.total_cost ?? 0), 0);
  const grossProfit = sales.reduce((s, x) => s + Number(x.gross_profit ?? 0), 0);
  const totalExpenses = expenses.reduce((s, x) => s + Number(x.amount ?? 0), 0);
  const netProfit = grossProfit - totalExpenses;
  const totalPurchases = purchases.reduce((s, x) => s + Number(x.total_amount ?? 0), 0);

  const byProduct = new Map<string, { name: string; qty: number; ml: number; revenue: number; cost: number; profit: number }>();
  const byDecantSize = new Map<string, { size: string; qty: number; revenue: number; profit: number }>();
  const byBrand = new Map<string, { brand: string; revenue: number; profit: number }>();
  const byMethod = new Map<string, { method: string; amount: number }>();

  for (const s of sales) {
    for (const pm of s.sale_payments ?? []) {
      const mName = pm.payment_methods?.name ?? "Other";
      const prev = byMethod.get(mName) ?? { method: mName, amount: 0 };
      prev.amount += Number(pm.amount ?? 0);
      byMethod.set(mName, prev);
    }
    for (const it of s.sale_items ?? []) {
      const pName = it.products?.name ?? "Item";
      const pEntry = byProduct.get(pName) ?? { name: pName, qty: 0, ml: 0, revenue: 0, cost: 0, profit: 0 };
      pEntry.qty += Number(it.quantity ?? 0);
      pEntry.ml += Number(it.total_ml ?? 0);
      pEntry.revenue += Number(it.line_total ?? 0);
      pEntry.cost += Number(it.total_cost ?? 0);
      pEntry.profit += Number(it.gross_profit ?? 0);
      byProduct.set(pName, pEntry);

      const bName = it.products?.brands?.name ?? "Other";
      const bEntry = byBrand.get(bName) ?? { brand: bName, revenue: 0, profit: 0 };
      bEntry.revenue += Number(it.line_total ?? 0);
      bEntry.profit += Number(it.gross_profit ?? 0);
      byBrand.set(bName, bEntry);

      if (it.decant_size_ml) {
        const sz = `${it.decant_size_ml}ml`;
        const dEntry = byDecantSize.get(sz) ?? { size: sz, qty: 0, revenue: 0, profit: 0 };
        dEntry.qty += Number(it.quantity ?? 0);
        dEntry.revenue += Number(it.line_total ?? 0);
        dEntry.profit += Number(it.gross_profit ?? 0);
        byDecantSize.set(sz, dEntry);
      }
    }
  }

  const pools: InventoryPoolState[] = (productsRes.data ?? []).map((p) => {
    const bal = Array.isArray(p.inventory_balances) ? p.inventory_balances[0] : p.inventory_balances;
    return {
      productId: p.id,
      productName: p.name,
      bottleSizeMl: Number(p.bottle_size_ml ?? 0),
      sealedBottles: Number(bal?.sealed_bottles ?? 0),
      openBottles: Number(bal?.open_bottles ?? 0),
      openBottleMl: Number(bal?.open_bottle_ml ?? 0),
      avgCostPerMl: Number(bal?.avg_cost_per_ml ?? 0),
      unitQty: Number(bal?.unit_qty ?? 0),
      avgUnitCost: Number(bal?.avg_unit_cost ?? 0),
      batches: [],
      preparedDecants: (p.decant_products ?? []).map((d: Record<string, unknown>) => ({
        decantSizeMl: Number(d.decant_size_ml ?? 0),
        availableQty: Number(d.available_qty ?? 0),
        avgLiquidCostPerMl: Number(d.avg_liquid_cost_per_ml ?? 0),
        avgPackagingCostPerUnit: Number(d.avg_packaging_cost_per_unit ?? 0),
        sellingPrice: Number(d.selling_price ?? 0),
      })),
    };
  });
  const pkgItems = (pkgRes.data ?? []).map((pk) => {
    const inv = Array.isArray(pk.packaging_inventory) ? pk.packaging_inventory[0] : pk.packaging_inventory;
    return {
      id: pk.id,
      name: pk.name,
      qtyOnHand: Number(inv?.qty_on_hand ?? 0),
      avgUnitCost: Number(inv?.avg_unit_cost ?? pk.unit_cost ?? 0),
    };
  });
  const valuation = calculateInventoryValuation(pools, pkgItems);

  const salePaymentsForAnalysis = sales.flatMap((s) =>
    ((s.sale_payments as Array<Record<string, unknown>> | undefined) ?? []).map((sp) => ({
      payment_method_id: (sp.payment_method_id as string | null) ?? null,
      amount: Number(sp.amount ?? 0),
      fee_amount: Number(sp.fee_amount ?? 0),
      payment_methods: Array.isArray(sp.payment_methods)
        ? (sp.payment_methods[0] as { name?: string | null; category?: string | null } | null)
        : (sp.payment_methods as { name?: string | null; category?: string | null } | null),
    }))
  );

  const normalizeJoin = <T extends Record<string, unknown>>(rows: T[] | null) =>
    (rows ?? []).map((r) => ({
      payment_method_id: (r.payment_method_id as string | null) ?? null,
      amount: Number(r.amount ?? 0),
      payment_methods: Array.isArray(r.payment_methods)
        ? (r.payment_methods[0] as { name?: string | null; category?: string | null } | null)
        : (r.payment_methods as { name?: string | null; category?: string | null } | null),
    }));

  const paymentMethodAnalysis = aggregatePaymentMethodAnalysis({
    methods: methodsRes.data ?? [],
    salePayments: salePaymentsForAnalysis,
    customerPayments: normalizeJoin(custPayRes.data),
    supplierPayments: normalizeJoin(supPayRes.data),
    expenses: normalizeJoin(expensesRes.data),
  });

  return NextResponse.json({
    financialSummary: {
      revenue,
      cogs,
      grossProfit,
      totalExpenses,
      netProfit,
      totalPurchases,
      supplierOutstanding: (suppliersRes.data ?? []).reduce((s, x) => s + Number(x.current_balance ?? 0), 0),
      customerOutstanding: (customersRes.data ?? []).reduce((s, x) => s + Number(x.outstanding_balance ?? 0), 0),
    },
    valuation,
    salesByProduct: Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue),
    salesByBrand: Array.from(byBrand.values()).sort((a, b) => b.revenue - a.revenue),
    salesByDecantSize: Array.from(byDecantSize.values()),
    salesByPaymentMethod: Array.from(byMethod.values()),
    paymentMethodAnalysis,
    inventoryRows: pools,
    purchases,
    expenses,
    suppliers: suppliersRes.data ?? [],
    customers: customersRes.data ?? [],
  });
}
