import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";
import { optionalText, optionalUuid } from "@/lib/validation";
import { getColomboTodayDateString } from "@/lib/format";

const posSaleSchema = z.object({
  customer_id: optionalUuid,
  status: z.enum(["completed", "held"]).default("completed"),
  sale_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Sale date must be YYYY-MM-DD")
    .optional(),
  discount_amount: z.coerce.number().min(0).default(0),
  notes: optionalText,
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        item_kind: z.enum([
          "full_bottle",
          "pre_prepared_decant",
          "on_demand_decant",
          "custom_ml",
          "unit_item",
        ]),
        decant_size_ml: z.coerce.number().min(0).optional(),
        quantity: z.coerce.number().positive(),
        unit_price: z.coerce.number().min(0),
        discount_amount: z.coerce.number().min(0).default(0),
        is_custom_price: z.boolean().default(false),
      })
    )
    .min(1),
  payments: z
    .array(
      z.object({
        payment_method_id: z.string().uuid(),
        amount: z.coerce.number().positive(),
        reference_number: z.string().optional().nullable(),
        gateway_transaction_id: z.string().optional().nullable(),
        fee_amount: z.coerce.number().min(0).default(0),
      })
    )
    .default([]),
});

export async function GET() {
  const auth = await requireStaffApi("pos.sell");
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [productsRes, categoriesRes, customersRes, methodsRes, settingsRes, heldRes, sizesRes] =
    await Promise.all([
      db
        .from("products")
        .select(
          "id, sku, barcode, name, image_url, product_type, is_decantable, bottle_size_ml, selling_price, price_per_ml, category_id, brands(name), categories(name), inventory_balances(*), decant_products(*)"
        )
        .eq("status", "active")
        .order("name"),
      db.from("categories").select("*").eq("is_active", true).order("name"),
      db.from("customers").select("*").eq("is_active", true).order("name"),
      db.from("payment_methods").select("*").eq("is_active", true).order("sort_order"),
      db.from("business_settings").select("*").limit(1).maybeSingle(),
      db
        .from("sales")
        .select("*, customers(name), sale_items(*, products(name, sku))")
        .eq("status", "held")
        .order("created_at", { ascending: false })
        .limit(20),
      db.from("decant_size_configs").select("*").eq("is_active", true).order("size_ml"),
    ]);

  return NextResponse.json({
    products: productsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    customers: customersRes.data ?? [],
    paymentMethods: methodsRes.data ?? [],
    settings: settingsRes.data ?? null,
    heldSales: heldRes.data ?? [],
    decantSizes: sizesRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("pos.sell");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = posSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (
    input.discount_amount > 0 ||
    input.items.some((i) => i.discount_amount > 0)
  ) {
    if (!hasPermission(auth.user.role_code, "pos.discount", auth.user.permissions)) {
      return NextResponse.json(
        { error: "Forbidden: missing permission to apply discounts" },
        { status: 403 }
      );
    }
  }

  if (input.items.some((i) => i.is_custom_price)) {
    if (!hasPermission(auth.user.role_code, "pos.custom_price", auth.user.permissions)) {
      return NextResponse.json(
        { error: "Forbidden: missing permission for custom price override" },
        { status: 403 }
      );
    }
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data, error } = await db.rpc("fn_process_pos_sale", {
    p_payload: input,
    p_user_id: auth.user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Fallback timestamp alignment if 0006_historical_dates_rpc.sql has not been applied yet
  const todayColombo = getColomboTodayDateString();
  if (input.sale_date && input.sale_date !== todayColombo && data?.sale_id) {
    const historicalIso = `${input.sale_date}T12:00:00+05:30`;
    await db
      .from("sales")
      .update({ sale_date: historicalIso })
      .eq("id", data.sale_id);
    await db
      .from("sale_payments")
      .update({ paid_at: historicalIso })
      .eq("sale_id", data.sale_id);
  }

  return NextResponse.json({ sale: data }, { status: 201 });
}
