import { NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateInventoryValuation, type InventoryPoolState } from "@/lib/domain/inventory-engine";

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const [productsRes, pkgRes, settingsRes] = await Promise.all([
    db
      .from("products")
      .select("*, brands(name), categories(name), inventory_balances(*), decant_products(*)")
      .eq("status", "active")
      .order("name"),
    db
      .from("packaging_products")
      .select("*, packaging_inventory(*)")
      .eq("is_active", true)
      .order("name"),
    db.from("business_settings").select("*").limit(1).maybeSingle(),
  ]);

  if (productsRes.error) {
    return NextResponse.json({ error: productsRes.error.message }, { status: 500 });
  }

  const pools: InventoryPoolState[] = (productsRes.data ?? []).map((p) => {
    const bal = Array.isArray(p.inventory_balances)
      ? p.inventory_balances[0]
      : p.inventory_balances;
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

  const packagingItems = (pkgRes.data ?? []).map((pk) => {
    const inv = Array.isArray(pk.packaging_inventory)
      ? pk.packaging_inventory[0]
      : pk.packaging_inventory;
    return {
      id: pk.id,
      sku: pk.sku,
      name: pk.name,
      packaging_type: pk.packaging_type,
      size_ml: pk.size_ml,
      reorder_level: Number(pk.reorder_level ?? 0),
      qtyOnHand: Number(inv?.qty_on_hand ?? 0),
      avgUnitCost: Number(inv?.avg_unit_cost ?? pk.unit_cost ?? 0),
    };
  });

  const valuation = calculateInventoryValuation(pools, packagingItems);

  return NextResponse.json({
    products: productsRes.data ?? [],
    packaging: packagingItems,
    valuation,
    settings: settingsRes.data ?? null,
  });
}
