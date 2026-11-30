import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const db = createAdminSupabaseClient() ?? auth.supabase;
  const canViewProfit = hasPermission(auth.user.role_code, "reports.profit", auth.user.permissions);

  const [saleRes, returnsRes, settingsRes] = await Promise.all([
    db
      .from("sales")
      .select(
        `
        *,
        customers(*),
        users(full_name),
        sale_items(*, products(id, name, sku, bottle_size_ml)),
        sale_payments(*, payment_methods(name, code))
      `
      )
      .eq("id", id)
      .single(),
    db
      .from("returns")
      .select("*, return_items(*, products(name))")
      .eq("sale_id", id)
      .order("created_at", { ascending: false }),
    db.from("business_settings").select("*").limit(1).maybeSingle(),
  ]);

  if (saleRes.error) {
    return NextResponse.json({ error: "Sale not found" }, { status: 404 });
  }

  return NextResponse.json({
    sale: {
      ...saleRes.data,
      total_cost: canViewProfit ? Number(saleRes.data.total_cost) : 0,
      gross_profit: canViewProfit ? Number(saleRes.data.gross_profit) : 0,
    },
    returns: returnsRes.data ?? [],
    settings: settingsRes.data ?? null,
    canViewProfit,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi("sales.cancel");
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const body = await req.json();
  const db = createAdminSupabaseClient() ?? auth.supabase;

  if (body.action === "cancel") {
    const { data: sale } = await db
      .from("sales")
      .select("*, sale_items(*)")
      .eq("id", id)
      .single();
    if (!sale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    if (sale.status === "cancelled") {
      return NextResponse.json({ error: "Sale already cancelled" }, { status: 400 });
    }

    // Reversal record preserves audit integrity rather than deleting transactions
    await db.from("sales").update({ status: "cancelled" }).eq("id", id);

    // Reverse sealed bottles or unit items if completed sale is cancelled
    if (sale.status === "completed") {
      for (const item of sale.sale_items ?? []) {
        if (item.item_kind === "full_bottle") {
          const { data: bal } = await db
            .from("inventory_balances")
            .select("*")
            .eq("product_id", item.product_id)
            .single();
          if (bal) {
            await db
              .from("inventory_balances")
              .update({
                sealed_bottles: Number(bal.sealed_bottles) + Number(item.quantity),
              })
              .eq("product_id", item.product_id);
          }
        } else if (item.item_kind === "pre_prepared_decant" && item.decant_size_ml) {
          const { data: dec } = await db
            .from("decant_products")
            .select("*")
            .eq("product_id", item.product_id)
            .eq("decant_size_ml", item.decant_size_ml)
            .maybeSingle();
          if (dec) {
            await db
              .from("decant_products")
              .update({
                available_qty: Number(dec.available_qty) + Number(item.quantity),
              })
              .eq("id", dec.id);
          }
        } else if (item.total_ml > 0) {
          const { data: bal } = await db
            .from("inventory_balances")
            .select("*")
            .eq("product_id", item.product_id)
            .single();
          if (bal) {
            await db
              .from("inventory_balances")
              .update({
                open_bottles: Math.max(1, Number(bal.open_bottles)),
                open_bottle_ml: Number(bal.open_bottle_ml) + Number(item.total_ml),
              })
              .eq("product_id", item.product_id);
          }
        }

        await db.from("inventory_movements").insert({
          product_id: item.product_id,
          movement_type: "stock_adjustment",
          qty_delta: item.quantity,
          ml_delta: item.total_ml,
          unit_cost: item.total_ml > 0 ? item.liquid_cost / item.total_ml : item.liquid_cost,
          total_cost: item.total_cost,
          reference_type: "sale_cancellation",
          reference_id: id,
          notes: `Reversal of cancelled invoice ${sale.invoice_number}`,
          created_by: auth.user.id,
        });
      }
    }

    await db.from("audit_logs").insert({
      user_id: auth.user.id,
      action: "sale_cancelled",
      module: "sales",
      record_id: id,
      previous_value: { status: sale.status },
      new_value: { status: "cancelled", reason: body.reason ?? null },
    });

    return NextResponse.json({ status: "cancelled" });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
