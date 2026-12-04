import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { allocatePurchaseCosts } from "@/lib/domain/inventory-engine";
import { optionalText, optionalUuid } from "@/lib/validation";
import { getColomboTodayDateString } from "@/lib/format";

const purchaseSchema = z.object({
  mode: z.enum(["receive_now", "purchase_order"]).default("receive_now"),
  supplier_id: z.string().uuid(),
  purchase_order_id: optionalUuid,
  invoice_number: optionalText,
  purchase_date: z.string().optional(),
  expected_date: optionalText,
  discount_amount: z.coerce.number().min(0).default(0),
  shipping_cost: z.coerce.number().min(0).default(0),
  customs_cost: z.coerce.number().min(0).default(0),
  import_duty_cost: z.coerce.number().min(0).default(0),
  transport_cost: z.coerce.number().min(0).default(0),
  other_charges: z.coerce.number().min(0).default(0),
  cost_allocation_method: z.enum(["by_value", "by_volume"]).default("by_value"),
  paid_amount: z.coerce.number().min(0).default(0),
  payment_method_id: optionalUuid,
  notes: optionalText,
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        entry_mode: z.enum(["full_bottle", "liquid_ml", "unit"]),
        bottle_size_ml: z.coerce.number().min(0).default(100),
        received_qty: z.coerce.number().min(0).default(0),
        received_ml: z.coerce.number().min(0).default(0),
        unit_cost: z.coerce.number().min(0).default(0),
        line_cost: z.coerce.number().min(0).optional(),
      })
    )
    .min(1),
});

export async function GET() {
  const auth = await requireStaffApi("purchase.create");
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [purchasesRes, poRes, suppliersRes, productsRes, methodsRes, brandsRes, categoriesRes] =
    await Promise.all([
      db
        .from("purchases")
        .select("*, suppliers(name, code), purchase_items(*, products(name, sku))")
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("purchase_orders")
        .select("*, suppliers(name, code), purchase_order_items(*, products(name, sku))")
        .order("created_at", { ascending: false })
        .limit(50),
      db.from("suppliers").select("id, name, code, current_balance").eq("is_active", true).order("name"),
      db.from("products").select("id, name, sku, bottle_size_ml, product_type, purchase_cost").eq("status", "active").order("name"),
      db.from("payment_methods").select("*").eq("is_active", true).order("sort_order"),
      db.from("brands").select("id, name").eq("is_active", true).order("name"),
      db.from("categories").select("id, name").eq("is_active", true).order("name"),
    ]);

  return NextResponse.json({
    purchases: purchasesRes.data ?? [],
    purchaseOrders: poRes.data ?? [],
    suppliers: suppliersRes.data ?? [],
    products: productsRes.data ?? [],
    paymentMethods: methodsRes.data ?? [],
    brands: brandsRes.data ?? [],
    categories: categoriesRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("purchase.create");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = purchaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const input = parsed.data;

  // Validate allocation math server-side first
  const allocated = allocatePurchaseCosts(
    input.items.map((it) => ({
      productId: it.product_id,
      entryMode: it.entry_mode,
      bottleSizeMl: it.bottle_size_ml,
      quantity: it.received_qty,
      mlQuantity: it.received_ml,
      lineBaseCost:
        it.line_cost !== undefined
          ? it.line_cost
          : it.entry_mode === "liquid_ml"
            ? it.received_ml * it.unit_cost
            : it.received_qty * it.unit_cost,
    })),
    {
      discountAmount: input.discount_amount,
      shippingCost: input.shipping_cost,
      customsCost: input.customs_cost,
      importDutyCost: input.import_duty_cost,
      transportCost: input.transport_cost,
      otherCharges: input.other_charges,
      allocationMethod: input.cost_allocation_method,
    }
  );

  if (input.mode === "purchase_order") {
    const subtotal = allocated.reduce((s, a) => s + a.baseCost, 0);
    const extra =
      input.shipping_cost +
      input.customs_cost +
      input.import_duty_cost +
      input.transport_cost +
      input.other_charges;
    const total = Math.max(0, subtotal + extra - input.discount_amount);
    const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
      .toString(36)
      .slice(2, 7)
      .toUpperCase()}`;

    const { data: po, error } = await db
      .from("purchase_orders")
      .insert({
        po_number: poNumber,
        supplier_id: input.supplier_id,
        status: "ordered",
        order_date: input.purchase_date ?? new Date().toISOString().slice(0, 10),
        expected_date: input.expected_date ?? null,
        subtotal,
        discount_amount: input.discount_amount,
        additional_cost: extra,
        total_amount: total,
        notes: input.notes ?? null,
        created_by: auth.user.id,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await db.from("purchase_order_items").insert(
      input.items.map((it, idx) => ({
        purchase_order_id: po.id,
        product_id: it.product_id,
        entry_mode: it.entry_mode,
        bottle_size_ml: it.bottle_size_ml,
        ordered_qty: it.received_qty,
        ordered_ml:
          it.entry_mode === "full_bottle"
            ? it.received_qty * it.bottle_size_ml
            : it.received_ml,
        unit_cost: it.unit_cost,
        line_total: allocated[idx]?.baseCost ?? 0,
      }))
    );

    return NextResponse.json({ purchaseOrder: po }, { status: 201 });
  }

  // Receive stock atomically via PostgreSQL RPC
  const { data, error } = await db.rpc("fn_receive_purchase", {
    p_payload: {
      ...input,
      items: input.items.map((it) => ({
        ...it,
        line_cost:
          it.line_cost !== undefined
            ? it.line_cost
            : it.entry_mode === "liquid_ml"
              ? it.received_ml * it.unit_cost
              : it.received_qty * it.unit_cost,
      })),
    },
    p_user_id: auth.user.id,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Align movement timestamps if a historical date was selected and 0006_historical_dates_rpc.sql isn't applied yet
  const todayColombo = getColomboTodayDateString();
  if (input.purchase_date && input.purchase_date !== todayColombo && data?.purchase_id) {
    const historicalIso = `${input.purchase_date}T12:00:00+05:30`;
    await db
      .from("inventory_movements")
      .update({ created_at: historicalIso })
      .eq("reference_id", data.purchase_id)
      .eq("reference_type", "purchase");
  }

  // If linked to a PO, update PO received status
  if (input.purchase_order_id) {
    await db
      .from("purchase_orders")
      .update({ status: "received" })
      .eq("id", input.purchase_order_id);
  }

  return NextResponse.json({ purchase: data }, { status: 201 });
}
