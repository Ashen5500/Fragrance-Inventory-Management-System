import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const decantSizeSchema = z.object({
  size_ml: z.coerce.number().positive(),
  label: z.string().min(1),
  default_markup_percent: z.coerce.number().min(0).default(50),
});

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const [productsRes, decantsRes, sizesRes, rulesRes, pkgRes, prodRunsRes] = await Promise.all([
    db
      .from("products")
      .select("id, sku, name, bottle_size_ml, price_per_ml, is_decantable, brands(name), inventory_balances(*)")
      .eq("is_decantable", true)
      .eq("status", "active")
      .order("name"),
    db
      .from("decant_products")
      .select("*, products(id, name, sku, bottle_size_ml, brands(name))")
      .order("decant_size_ml"),
    db.from("decant_size_configs").select("*").eq("is_active", true).order("size_ml"),
    db.from("decant_packaging_rules").select("*, packaging_products(id, name, sku, unit_cost)"),
    db.from("packaging_products").select("*, packaging_inventory(*)").eq("is_active", true).order("name"),
    db
      .from("decant_production")
      .select("*, products(name, sku), decant_production_items(*)")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return NextResponse.json({
    decantableProducts: productsRes.data ?? [],
    preparedDecants: decantsRes.data ?? [],
    sizeConfigs: sizesRes.data ?? [],
    packagingRules: rulesRes.data ?? [],
    packaging: pkgRes.data ?? [],
    productionRuns: prodRunsRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("inventory.decant");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = decantSizeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid decant size config" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data, error } = await db
    .from("decant_size_configs")
    .upsert({ ...parsed.data, is_standard: false, is_active: true }, { onConflict: "size_ml" })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ sizeConfig: data }, { status: 201 });
}
