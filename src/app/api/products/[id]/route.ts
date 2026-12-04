import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatZodError, optionalText, optionalUuid } from "@/lib/validation";

const updateSchema = z.object({
  sku: z.string().trim().min(2).optional(),
  barcode: optionalText,
  name: z.string().trim().min(2).optional(),
  brand_id: optionalUuid,
  fragrance_name: z.string().trim().min(1).optional(),
  fragrance_variant: optionalText,
  category_id: optionalUuid,
  product_type: z
    .enum([
      "volume_based",
      "unit_based",
      "decantable",
      "non_decantable",
      "accessory",
      "packaging",
    ])
    .optional(),
  is_decantable: z.boolean().optional(),
  description: optionalText,
  image_url: optionalText,
  default_supplier_id: optionalUuid,
  bottle_size_ml: z.coerce.number().min(0).optional(),
  unit_of_measure: z.enum(["ml", "bottle", "piece", "set"]).optional(),
  purchase_cost: z.coerce.number().min(0).optional(),
  selling_price: z.coerce.number().min(0).optional(),
  price_per_ml: z.coerce.number().min(0).optional(),
  min_stock_level: z.coerce.number().min(0).optional(),
  max_stock_level: z.coerce.number().min(0).optional(),
  reorder_level: z.coerce.number().min(0).optional(),
  status: z.enum(["active", "inactive", "discontinued"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [productRes, movementsRes] = await Promise.all([
    db
      .from("products")
      .select(
        "*, brands(id, name), categories(id, name), inventory_balances(*), decant_products(*)"
      )
      .eq("id", id)
      .single(),
    db
      .from("inventory_movements")
      .select("*")
      .eq("product_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (productRes.error) {
    return NextResponse.json({ error: productRes.error.message }, { status: 404 });
  }

  return NextResponse.json({
    product: productRes.data,
    movements: movementsRes.data ?? [],
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi("products.manage");
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error), issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data: existing } = await db.from("products").select("*").eq("id", id).single();
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const { data: updated, error } = await db
    .from("products")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "product_updated",
    module: "products",
    record_id: id,
    previous_value: existing,
    new_value: updated,
  });

  return NextResponse.json({ product: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi("products.manage");
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  // Preserve historical integrity by marking discontinued rather than deleting referenced rows
  const { data: updated, error } = await db
    .from("products")
    .update({ status: "discontinued" })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "product_discontinued",
    module: "products",
    record_id: id,
    new_value: updated,
  });

  return NextResponse.json({ product: updated });
}
