import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { canReturnToSellableStock } from "@/lib/domain/inventory-engine";
import { optionalText, optionalUuid } from "@/lib/validation";

const returnSchema = z.object({
  sale_id: z.string().uuid(),
  disposition: z.enum(["refund", "exchange", "store_credit"]),
  payment_method_id: optionalUuid,
  reason: z.string().min(2),
  notes: optionalText,
  items: z
    .array(
      z.object({
        sale_item_id: z.string().uuid(),
        product_id: z.string().uuid(),
        quantity: z.coerce.number().positive(),
        ml_returned: z.coerce.number().min(0).default(0),
        condition: z.enum([
          "sealed_resellable",
          "opened_liquid_usable",
          "damaged_non_sellable",
        ]),
        restock_approved: z.boolean().default(false),
        refund_amount: z.coerce.number().min(0),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("sales.refund");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = returnSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid return request", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const input = parsed.data;

  const { data: sale } = await db
    .from("sales")
    .select("*, sale_items(*)")
    .eq("id", input.sale_id)
    .single();
  if (!sale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });

  const totalRefund = input.items.reduce((s, it) => s + it.refund_amount, 0);
  const retNum = `RET-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const { data: ret, error } = await db
    .from("returns")
    .insert({
      return_number: retNum,
      sale_id: input.sale_id,
      customer_id: sale.customer_id,
      disposition: input.disposition,
      refund_amount: totalRefund,
      payment_method_id: input.payment_method_id || null,
      reason: input.reason,
      notes: input.notes ?? null,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  for (const item of input.items) {
    const canRestock = canReturnToSellableStock(item.condition, item.restock_approved);

    await db.from("return_items").insert({
      return_id: ret.id,
      sale_item_id: item.sale_item_id,
      product_id: item.product_id,
      quantity: item.quantity,
      ml_returned: item.ml_returned,
      condition: item.condition,
      restock_approved: canRestock,
      refund_amount: item.refund_amount,
    });

    if (canRestock) {
      const origItem = (sale.sale_items ?? []).find(
        (si: Record<string, unknown>) => si.id === item.sale_item_id
      );
      const { data: bal } = await db
        .from("inventory_balances")
        .select("*")
        .eq("product_id", item.product_id)
        .single();

      if (bal) {
        if (item.condition === "sealed_resellable" && origItem?.item_kind === "full_bottle") {
          await db
            .from("inventory_balances")
            .update({ sealed_bottles: Number(bal.sealed_bottles) + Number(item.quantity) })
            .eq("product_id", item.product_id);
        } else if (item.ml_returned > 0) {
          await db
            .from("inventory_balances")
            .update({
              open_bottles: Math.max(1, Number(bal.open_bottles)),
              open_bottle_ml: Number(bal.open_bottle_ml) + item.ml_returned,
            })
            .eq("product_id", item.product_id);
        }
      }

      await db.from("inventory_movements").insert({
        product_id: item.product_id,
        movement_type: "customer_return",
        qty_delta: item.quantity,
        ml_delta: item.ml_returned,
        unit_cost: Number(bal?.avg_cost_per_ml ?? 0),
        total_cost: item.ml_returned * Number(bal?.avg_cost_per_ml ?? 0),
        reference_type: "return",
        reference_id: ret.id,
        notes: `Customer return (${item.condition}) - ${retNum}`,
        created_by: auth.user.id,
      });
    } else {
      await db.from("inventory_movements").insert({
        product_id: item.product_id,
        movement_type: "damage",
        qty_delta: 0,
        ml_delta: 0,
        reference_type: "return",
        reference_id: ret.id,
        notes: `Non-restockable return (${item.condition}) - ${retNum}`,
        created_by: auth.user.id,
      });
    }
  }

  if (input.disposition === "store_credit" && sale.customer_id) {
    const { data: cust } = await db
      .from("customers")
      .select("store_credit")
      .eq("id", sale.customer_id)
      .single();
    if (cust) {
      await db
        .from("customers")
        .update({ store_credit: Number(cust.store_credit) + totalRefund })
        .eq("id", sale.customer_id);
    }
  }

  const nextSaleStatus =
    totalRefund >= Number(sale.total_amount) ? "refunded" : "partially_refunded";
  await db
    .from("sales")
    .update({ status: nextSaleStatus, payment_status: "refunded" })
    .eq("id", input.sale_id);

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "customer_return_processed",
    module: "sales",
    record_id: ret.id,
    new_value: { return_number: retNum, refund_amount: totalRefund, disposition: input.disposition },
  });

  return NextResponse.json({ returnRecord: ret }, { status: 201 });
}
