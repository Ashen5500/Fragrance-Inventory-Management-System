import { NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";
import { calculateInventoryValuation, type InventoryPoolState } from "@/lib/domain/inventory-engine";

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const canViewProfit = hasPermission(auth.user.role_code, "reports.profit", auth.user.permissions);

  const [
    salesRes,
    productsRes,
    pkgRes,
    purchasesRes,
    suppliersRes,
    customersRes,
    movementsRes,
    adjustmentsRes,
    settingsRes,
  ] = await Promise.all([
    db
      .from("sales")
      .select(
        "*, customers(name), sale_items(*, products(name, sku, brands(name), categories(name))), sale_payments(*, payment_methods(name))"
      )
      .order("sale_date", { ascending: false })
      .limit(400),
    db
      .from("products")
      .select("*, brands(name), categories(name), inventory_balances(*), decant_products(*)")
      .eq("status", "active"),
    db.from("packaging_products").select("*, packaging_inventory(*)").eq("is_active", true),
    db.from("purchases").select("*, suppliers(name)").order("purchase_date", { ascending: false }).limit(20),
    db.from("suppliers").select("id, name, code, current_balance").gt("current_balance", 0).order("current_balance", { ascending: false }),
    db.from("customers").select("id, name, code, outstanding_balance").gt("outstanding_balance", 0),
    db.from("inventory_movements").select("movement_type, ml_delta, created_at").order("created_at", { ascending: false }).limit(300),
    db.from("stock_adjustments").select("id, adjustment_number, cost_impact, status").eq("status", "pending_approval"),
    db.from("business_settings").select("*").limit(1).maybeSingle(),
  ]);

  const settings = settingsRes.data;
  const lowMlThreshold = Number(settings?.low_ml_threshold ?? 150);

  const now = new Date();
  const todayStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
  const monthPrefix = todayStr.slice(0, 7);

  const completedSales = (salesRes.data ?? []).filter((s) => s.status === "completed");

  let todaySales = 0;
  let todayProfit = 0;
  let monthSales = 0;
  let monthProfit = 0;

  const dailyMap = new Map<string, { date: string; sales: number; profit: number }>();
  const monthlyMap = new Map<string, { month: string; revenue: number; profit: number }>();
  const catMap = new Map<string, number>();
  const brandSalesMap = new Map<string, number>();
  const paymentMap = new Map<string, number>();
  const bestProdMap = new Map<string, { name: string; qty: number; revenue: number }>();
  const bestDecantMap = new Map<string, { label: string; qty: number; revenue: number }>();

  for (const s of completedSales) {
    const dStr = new Date(s.sale_date).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
    const mStr = dStr.slice(0, 7);
    const total = Number(s.total_amount ?? 0);
    const profit = canViewProfit ? Number(s.gross_profit ?? 0) : 0;

    if (dStr === todayStr) {
      todaySales += total;
      todayProfit += profit;
    }
    if (mStr === monthPrefix) {
      monthSales += total;
      monthProfit += profit;
    }

    const dEntry = dailyMap.get(dStr) ?? { date: dStr, sales: 0, profit: 0 };
    dEntry.sales += total;
    dEntry.profit += profit;
    dailyMap.set(dStr, dEntry);

    const mEntry = monthlyMap.get(mStr) ?? { month: mStr, revenue: 0, profit: 0 };
    mEntry.revenue += total;
    mEntry.profit += profit;
    monthlyMap.set(mStr, mEntry);

    for (const pm of s.sale_payments ?? []) {
      const mName = pm.payment_methods?.name ?? "Other";
      paymentMap.set(mName, (paymentMap.get(mName) ?? 0) + Number(pm.amount ?? 0));
    }

    for (const it of s.sale_items ?? []) {
      const prod = it.products;
      const pName = prod?.name ?? "Item";
      const lineTotal = Number(it.line_total ?? 0);
      const qty = Number(it.quantity ?? 0);

      const cName = prod?.categories?.name ?? "Other";
      catMap.set(cName, (catMap.get(cName) ?? 0) + lineTotal);

      const bName = prod?.brands?.name ?? "Other";
      brandSalesMap.set(bName, (brandSalesMap.get(bName) ?? 0) + lineTotal);

      const bp = bestProdMap.get(pName) ?? { name: pName, qty: 0, revenue: 0 };
      bp.qty += qty;
      bp.revenue += lineTotal;
      bestProdMap.set(pName, bp);

      if (
        it.item_kind === "pre_prepared_decant" ||
        it.item_kind === "on_demand_decant" ||
        it.item_kind === "custom_ml"
      ) {
        const dLabel = `${pName} (${it.decant_size_ml ?? it.ml_per_unit}ml)`;
        const bd = bestDecantMap.get(dLabel) ?? { label: dLabel, qty: 0, revenue: 0 };
        bd.qty += qty;
        bd.revenue += lineTotal;
        bestDecantMap.set(dLabel, bd);
      }
    }
  }

  // Inventory & Valuation
  let totalBottleAndUnitQty = 0;
  const brandValMap = new Map<string, number>();
  const lowStockItems: Array<{
    id: string;
    name: string;
    sku: string;
    sealedBottles: number;
    totalMl: number;
    reorderLevel: number;
    alertType: string;
  }> = [];

  const pools: InventoryPoolState[] = (productsRes.data ?? []).map((p) => {
    const bal = Array.isArray(p.inventory_balances)
      ? p.inventory_balances[0]
      : p.inventory_balances;
    const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands;
    const decants = (p.decant_products ?? []).map((d: Record<string, unknown>) => ({
      decantSizeMl: Number(d.decant_size_ml ?? 0),
      availableQty: Number(d.available_qty ?? 0),
      avgLiquidCostPerMl: Number(d.avg_liquid_cost_per_ml ?? 0),
      avgPackagingCostPerUnit: Number(d.avg_packaging_cost_per_unit ?? 0),
      sellingPrice: Number(d.selling_price ?? 0),
    }));

    const sealed = Number(bal?.sealed_bottles ?? 0);
    const openMl = Number(bal?.open_bottle_ml ?? 0);
    const unitQty = Number(bal?.unit_qty ?? 0);
    const bottleSize = Number(p.bottle_size_ml ?? 0);
    const decantMl = decants.reduce(
      (s: number, d: { availableQty: number; decantSizeMl: number }) =>
        s + d.availableQty * d.decantSizeMl,
      0
    );
    const totalMl = sealed * bottleSize + openMl + decantMl;
    const avgMl = Number(bal?.avg_cost_per_ml ?? 0);
    const isUnit = p.product_type === "accessory" || p.product_type === "unit_based";
    const itemVal = isUnit ? unitQty * Number(bal?.avg_unit_cost ?? 0) : totalMl * avgMl;

    totalBottleAndUnitQty += isUnit
      ? unitQty
      : sealed + Number(bal?.open_bottles ?? 0);

    const bName = (brand as { name?: string } | null)?.name ?? "Other";
    brandValMap.set(bName, (brandValMap.get(bName) ?? 0) + itemVal);

    if (isUnit) {
      if (unitQty <= Number(p.reorder_level ?? 0)) {
        lowStockItems.push({
          id: p.id,
          name: p.name,
          sku: p.sku,
          sealedBottles: unitQty,
          totalMl: 0,
          reorderLevel: Number(p.reorder_level ?? 0),
          alertType: unitQty <= 0 ? "Out of Stock" : "Low Stock",
        });
      }
    } else if (sealed <= Number(p.reorder_level ?? 0) || totalMl <= lowMlThreshold) {
      lowStockItems.push({
        id: p.id,
        name: p.name,
        sku: p.sku,
        sealedBottles: sealed,
        totalMl,
        reorderLevel: Number(p.reorder_level ?? 0),
        alertType: totalMl <= 0 ? "Out of Stock" : sealed <= Number(p.reorder_level ?? 0) ? "Low Stock" : "Low ML",
      });
    }

    return {
      productId: p.id,
      productName: p.name,
      bottleSizeMl: bottleSize,
      sealedBottles: sealed,
      openBottles: Number(bal?.open_bottles ?? 0),
      openBottleMl: openMl,
      avgCostPerMl: avgMl,
      unitQty,
      avgUnitCost: Number(bal?.avg_unit_cost ?? 0),
      batches: [],
      preparedDecants: decants,
    };
  });

  const packagingItems = (pkgRes.data ?? []).map((pk) => {
    const inv = Array.isArray(pk.packaging_inventory)
      ? pk.packaging_inventory[0]
      : pk.packaging_inventory;
    return {
      id: pk.id,
      name: pk.name,
      qtyOnHand: Number(inv?.qty_on_hand ?? 0),
      avgUnitCost: Number(inv?.avg_unit_cost ?? pk.unit_cost ?? 0),
      reorderLevel: Number(pk.reorder_level ?? 0),
    };
  });

  const valuation = calculateInventoryValuation(pools, packagingItems);
  const pendingSupplierPayments = (suppliersRes.data ?? []).reduce(
    (s, sup) => s + Number(sup.current_balance ?? 0),
    0
  );
  const outstandingCustomerPayments = (customersRes.data ?? []).reduce(
    (s, c) => s + Number(c.outstanding_balance ?? 0),
    0
  );

  const movementAgg = new Map<string, { type: string; count: number; totalMl: number }>();
  for (const m of movementsRes.data ?? []) {
    const prev = movementAgg.get(m.movement_type) ?? {
      type: m.movement_type.replaceAll("_", " "),
      count: 0,
      totalMl: 0,
    };
    prev.count += 1;
    prev.totalMl += Math.abs(Number(m.ml_delta ?? 0));
    movementAgg.set(m.movement_type, prev);
  }

  const lowPackagingAlerts = packagingItems
    .filter((pk) => pk.qtyOnHand <= pk.reorderLevel)
    .map((pk) => `${pk.name} (${pk.qtyOnHand} left)`);

  return NextResponse.json({
    canViewProfit,
    kpis: {
      todaySales,
      todayProfit,
      monthSales,
      monthProfit,
      totalInventoryValue: valuation.totalInventoryValue,
      totalInventoryQty: totalBottleAndUnitQty,
      totalInventoryMl: valuation.totalLiquidMl,
      lowStockCount: lowStockItems.length,
      pendingSupplierPayments,
      outstandingCustomerPayments,
    },
    charts: {
      dailySalesTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
      monthlyFinancials: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12),
      salesByCategory: Array.from(catMap.entries()).map(([name, value]) => ({ name, value })),
      salesByBrand: Array.from(brandSalesMap.entries()).map(([name, value]) => ({ name, value })),
      salesByPaymentMethod: Array.from(paymentMap.entries()).map(([name, value]) => ({ name, value })),
      bestSellingProducts: Array.from(bestProdMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 7),
      bestSellingDecants: Array.from(bestDecantMap.values()).sort((a, b) => b.qty - a.qty).slice(0, 7),
      inventoryValueByBrand: Array.from(brandValMap.entries()).map(([name, value]) => ({
        name,
        value: Math.round(value * 100) / 100,
      })),
      stockMovementAnalysis: Array.from(movementAgg.values()),
    },
    tables: {
      recentSales: completedSales.slice(0, 8),
      lowStockItems: lowStockItems.slice(0, 10),
      recentPurchases: (purchasesRes.data ?? []).slice(0, 8),
      outstandingSuppliers: (suppliersRes.data ?? []).slice(0, 8),
      bestSellingProducts: Array.from(bestProdMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    },
    alerts: {
      lowStockItems,
      lowPackagingAlerts,
      pendingAdjustmentsCount: (adjustmentsRes.data ?? []).length,
      pendingSupplierPayments,
      outstandingCustomerPayments,
    },
  });
}
