import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";
import { formatZodError, optionalText, optionalUuid } from "@/lib/validation";

const productCreateSchema = z.object({
  sku: z.string().trim().min(2, "SKU must be at least 2 characters"),
  barcode: optionalText,
  name: z.string().trim().min(2, "Product name must be at least 2 characters"),
  brand_id: optionalUuid,
  fragrance_name: z.string().trim().min(1, "Fragrance line is required"),
  fragrance_variant: optionalText,
  category_id: optionalUuid,
  product_type: z.enum([
    "volume_based",
    "unit_based",
    "decantable",
    "non_decantable",
    "accessory",
    "packaging",
  ]),
  is_decantable: z.boolean().default(true),
  description: optionalText,
  image_url: optionalText,
  default_supplier_id: optionalUuid,
  bottle_size_ml: z.coerce.number().min(0).default(100),
  unit_of_measure: z.enum(["ml", "bottle", "piece", "set"]).default("ml"),
  purchase_cost: z.coerce.number().min(0).default(0),
  selling_price: z.coerce.number().min(0).default(0),
  price_per_ml: z.coerce.number().min(0).default(0),
  min_stock_level: z.coerce.number().min(0).default(2),
  max_stock_level: z.coerce.number().min(0).default(50),
  reorder_level: z.coerce.number().min(0).default(3),
  status: z.enum(["active", "inactive", "discontinued"]).default("active"),
});

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;
  const canViewCost = hasPermission(auth.user.role_code, "purchase.edit_cost", auth.user.permissions) ||
    hasPermission(auth.user.role_code, "reports.profit", auth.user.permissions);

  const [productsRes, brandsRes, categoriesRes, suppliersRes] = await Promise.all([
    db
      .from("products")
      .select(
        `
        *,
        brands(id, name),
        categories(id, name),
        inventory_balances(*),
        decant_products(*)
      `
      )
      .order("created_at", { ascending: false }),
    db.from("brands").select("*").order("name"),
    db.from("categories").select("*").order("name"),
    db.from("suppliers").select("id, name, code").eq("is_active", true).order("name"),
  ]);

  if (productsRes.error) {
    return NextResponse.json({ error: productsRes.error.message }, { status: 500 });
  }

  const products = (productsRes.data ?? []).map((p) => {
    const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands;
    const category = Array.isArray(p.categories) ? p.categories[0] : p.categories;
    const balance = Array.isArray(p.inventory_balances)
      ? p.inventory_balances[0]
      : p.inventory_balances;

    return {
      ...p,
      purchase_cost: canViewCost ? Number(p.purchase_cost) : 0,
      brand_name: brand?.name ?? null,
      category_name: category?.name ?? null,
      balance: balance
        ? {
            ...balance,
            avg_cost_per_ml: canViewCost ? Number(balance.avg_cost_per_ml) : 0,
            avg_unit_cost: canViewCost ? Number(balance.avg_unit_cost) : 0,
          }
        : null,
      decants: p.decant_products ?? [],
    };
  });

  return NextResponse.json({
    products,
    brands: brandsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    suppliers: suppliersRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("products.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = productCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error), issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const payload = {
    ...parsed.data,
    barcode: parsed.data.barcode?.trim() || null,
    brand_id: parsed.data.brand_id || null,
    category_id: parsed.data.category_id || null,
    default_supplier_id: parsed.data.default_supplier_id || null,
  };

  const { data: product, error } = await db
    .from("products")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await db.from("inventory_balances").insert({
    product_id: product.id,
    sealed_bottles: 0,
    open_bottles: 0,
    open_bottle_ml: 0,
    avg_cost_per_ml:
      product.bottle_size_ml > 0 ? product.purchase_cost / product.bottle_size_ml : 0,
    unit_qty: 0,
    avg_unit_cost: product.purchase_cost,
  });

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "product_created",
    module: "products",
    record_id: product.id,
    new_value: product,
  });

  return NextResponse.json({ product }, { status: 201 });
}
